import { createWriteStream } from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import { pipeline } from 'node:stream/promises'
import { LayerImportError } from '@faufil/domain'
import {
	type AddressPolicy,
	OutgoingAddressRefusedError,
	guardedLookup,
	parseOutgoingUrl as parseSharedOutgoingUrl,
	publicAddressPolicy,
} from '@faufil/shared/src/net/outgoing-address'

// Outgoing calls of the import service (a remote GeoJSON, a
// WFS, an Overpass query, an ArcGIS service, the sources of a VRT). Only public
// http(s) addresses go through. The check runs on every address the name
// resolves to, at connection time (so a DNS answer that changes between a check
// and the connect cannot slip through), and again on every redirect.

const MAX_REDIRECTS = 5

// The address rules themselves live in `@faufil/shared`, shared with the
// UnifiedPush transport. Here they are wrapped so a refusal reads as the import's own
// `address-refused` error.
export { publicAddressPolicy, type AddressPolicy }

function refuse(message: string): LayerImportError {
	return new LayerImportError('address-refused', message)
}

function asImportError(error: unknown): unknown {
	return error instanceof OutgoingAddressRefusedError ? refuse(error.message) : error
}

export function parseOutgoingUrl(raw: string, policy: AddressPolicy = publicAddressPolicy): URL {
	try {
		return parseSharedOutgoingUrl(raw, policy)
	} catch (error) {
		throw asImportError(error)
	}
}

export interface FetchLimits {
	maxBytes: number
	// Whole call, redirects and body included.
	timeoutMs: number
}

export interface FetchRequest {
	url: string
	method?: 'GET' | 'POST'
	headers?: Record<string, string>
	body?: string
}

export interface SafeFetchResult {
	finalUrl: string
	contentType: string
	bytes: number
}

function timeoutError(): LayerImportError {
	return new LayerImportError('timeout', 'La source n’a pas répondu à temps.')
}

function tooLargeError(maxBytes: number): LayerImportError {
	return new LayerImportError(
		'too-large',
		`La source dépasse ${Math.round(maxBytes / 1_000_000)} Mo.`,
	)
}

export interface SafeFetcher {
	// The syntax-level checks of an address under this fetcher's policy.
	parseUrl(raw: string): URL
	toFile(request: FetchRequest, destination: string, limits: FetchLimits): Promise<SafeFetchResult>
	toBuffer(request: FetchRequest, limits: FetchLimits): Promise<{ body: Buffer } & SafeFetchResult>
}

export function createSafeFetcher(policy: AddressPolicy = publicAddressPolicy): SafeFetcher {
	const lookup = guardedLookup(policy)

	// One request; resolves with the response when it is a final (non-redirect) answer
	// or the Location to follow.
	function requestOnce(
		url: URL,
		request: FetchRequest,
		signal: AbortSignal,
	): Promise<{ response: http.IncomingMessage } | { redirect: string }> {
		return new Promise((resolve, reject) => {
			const transport = url.protocol === 'https:' ? https : http
			const req = transport.request(
				url,
				{
					method: request.method ?? 'GET',
					headers: { 'user-agent': 'navis-import', accept: '*/*', ...request.headers },
					lookup: lookup as never,
					signal,
				},
				(response) => {
					const status = response.statusCode ?? 0
					const location = response.headers.location
					if (status >= 300 && status < 400 && location) {
						response.resume()
						resolve({ redirect: new URL(location, url).toString() })
						return
					}
					if (status < 200 || status >= 300) {
						response.resume()
						reject(
							new LayerImportError('unreachable', `La source a répondu avec l’erreur ${status}.`),
						)
						return
					}
					resolve({ response })
				},
			)
			req.on('error', reject)
			if (request.body !== undefined) req.write(request.body)
			req.end()
		})
	}

	async function open(request: FetchRequest, signal: AbortSignal) {
		let current = request
		for (let hops = 0; hops <= MAX_REDIRECTS; hops++) {
			const url = parseOutgoingUrl(current.url, policy)
			const result = await requestOnce(url, current, signal)
			if ('response' in result) return { response: result.response, finalUrl: url.toString() }
			// A redirect to a GET: the body of a POST is not replayed.
			current = { url: result.redirect }
		}
		throw refuse('Trop de redirections.')
	}

	function mapError(error: unknown, signal: AbortSignal): unknown {
		if (error instanceof LayerImportError) return error
		if (error instanceof OutgoingAddressRefusedError) return asImportError(error)
		if (signal.aborted) return timeoutError()
		const code = (error as NodeJS.ErrnoException | undefined)?.code
		if (code === 'ETIMEDOUT' || code === 'ABORT_ERR') return timeoutError()
		// A refusal raised inside `lookup` reaches here wrapped by the socket layer.
		if (error instanceof Error && error.cause instanceof OutgoingAddressRefusedError) {
			return asImportError(error.cause)
		}
		return new LayerImportError('unreachable', 'La source est injoignable.')
	}

	async function run<T>(
		request: FetchRequest,
		limits: FetchLimits,
		consume: (
			response: http.IncomingMessage,
			signal: AbortSignal,
			result: Omit<SafeFetchResult, 'bytes'>,
		) => Promise<T>,
	): Promise<T> {
		const controller = new AbortController()
		const timer = setTimeout(() => controller.abort(), limits.timeoutMs)
		try {
			const { response, finalUrl } = await open(request, controller.signal)
			const declared = Number(response.headers['content-length'])
			if (Number.isFinite(declared) && declared > limits.maxBytes) {
				response.destroy()
				throw tooLargeError(limits.maxBytes)
			}
			return await consume(response, controller.signal, {
				finalUrl,
				contentType: String(response.headers['content-type'] ?? ''),
			})
		} catch (error) {
			throw mapError(error, controller.signal)
		} finally {
			clearTimeout(timer)
		}
	}

	// Counts what flows through and aborts the response past the cap.
	async function* capped(response: http.IncomingMessage, maxBytes: number, count: { n: number }) {
		for await (const chunk of response) {
			count.n += (chunk as Buffer).length
			if (count.n > maxBytes) {
				response.destroy()
				throw tooLargeError(maxBytes)
			}
			yield chunk
		}
	}

	return {
		parseUrl: (raw) => parseOutgoingUrl(raw, policy),
		toFile: (request, destination, limits) =>
			run(request, limits, async (response, signal, result) => {
				const count = { n: 0 }
				await pipeline(capped(response, limits.maxBytes, count), createWriteStream(destination), {
					signal,
				})
				return { ...result, bytes: count.n }
			}),
		toBuffer: (request, limits) =>
			run(request, limits, async (response, signal, result) => {
				const count = { n: 0 }
				const chunks: Buffer[] = []
				for await (const chunk of capped(response, limits.maxBytes, count)) {
					if (signal.aborted) throw timeoutError()
					chunks.push(chunk as Buffer)
				}
				return { ...result, body: Buffer.concat(chunks), bytes: count.n }
			}),
	}
}
