// Le test que l'absence de harnais HTTP/2 avait laissé manquer : le crash que
// `stripHttp1OnlyHeaders` corrige ne se voit d'aucune façon en HTTP/1.1, et tout le reste
// de la suite tourne en HTTP/1.1.
//
// Monté en h2c (HTTP/2 en clair, `http2.createServer`) plutôt qu'en TLS : le site du jet est
// `Http2ServerResponse.writeHead`, atteint à l'identique avec ou sans chiffrement, et un
// certificat à générer en CI ne ferait qu'ajouter une raison d'échouer sans rien tester de
// plus. Un vrai serveur et un vrai client, pas un mock : ce qui est vérifié ici est
// justement le comportement de Node sous la couche fetch, qu'un mock reproduirait à ma
// place — donc mal.
import { connect as connectHttp2, createServer } from 'node:http2'
import type { AddressInfo } from 'node:net'
import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { afterEach, describe, expect, it } from 'vitest'

import { isHttp2Request, stripHttp1OnlyHeaders } from './http2-headers'

// Exactement ce que renvoie tRPC v11 pour un appel `accept: application/jsonl`
// (`httpBatchStreamLink`, le chemin par défaut de l'App PC) : un corps streamé portant
// `transfer-encoding: chunked`.
function jsonlApp(options: { withMiddleware: boolean }): Hono {
	const app = new Hono()
	if (options.withMiddleware) app.use(stripHttp1OnlyHeaders())
	app.get('/trpc/whatever', () => {
		const stream = new ReadableStream({
			start(controller) {
				controller.enqueue(new TextEncoder().encode('{"0":[[]]}\n'))
				controller.close()
			},
		})
		return new Response(stream, {
			headers: { 'content-type': 'application/json', 'transfer-encoding': 'chunked' },
		})
	})
	return app
}

let close: (() => Promise<void>) | null = null

afterEach(async () => {
	await close?.()
	close = null
})

async function startH2c(app: Hono): Promise<number> {
	const server = serve({ fetch: app.fetch, port: 0, createServer })
	await new Promise((resolve) => server.once('listening', resolve))
	close = () => new Promise((resolve) => server.close(() => resolve()))
	return (server.address() as AddressInfo).port
}

function get(
	port: number,
	path: string,
): Promise<{ headers: Record<string, string | string[] | undefined>; body: string }> {
	return new Promise((resolve, reject) => {
		const client = connectHttp2(`http://localhost:${port}`)
		client.on('error', reject)
		const req = client.request({ ':path': path })
		let body = ''
		let headers: Record<string, string | string[] | undefined> = {}
		req.on('response', (received) => {
			headers = received as Record<string, string | string[] | undefined>
		})
		req.setEncoding('utf8')
		req.on('data', (chunk) => {
			body += chunk
		})
		req.on('error', reject)
		req.on('end', () => {
			client.close()
			resolve({ headers, body })
		})
	})
}

describe('stripHttp1OnlyHeaders', () => {
	it('sert une réponse streamée en HTTP/2 sans tuer le process', async () => {
		const port = await startH2c(jsonlApp({ withMiddleware: true }))

		const response = await get(port, '/trpc/whatever')

		// Sans le middleware, Node lève ERR_HTTP2_INVALID_CONNECTION_HEADERS dans
		// `writeHead`, puis une seconde fois dans le gestionnaire d'erreur de
		// @hono/node-server : le process meurt avant d'avoir répondu quoi que ce soit.
		expect(response.headers[':status']).toBe(200)
		expect(response.headers['transfer-encoding']).toBeUndefined()
		// Le corps arrive entier : retirer l'en-tête ne casse pas le streaming, HTTP/2
		// portant lui-même le découpage en trames.
		expect(response.body).toBe('{"0":[[]]}\n')
	})

	it("laisse l'en-tête intact hors HTTP/2 — le chemin streamé n'est pas touché", () => {
		// `c.env` d'une requête HTTP/1.1 (`httpVersionMajor: 1`), et le cas où @hono/node-server
		// n'expose pas de requête Node du tout (tests, adapters non-Node).
		expect(isHttp2Request({ incoming: { httpVersionMajor: 1 } })).toBe(false)
		expect(isHttp2Request({})).toBe(false)
		expect(isHttp2Request(undefined)).toBe(false)
		expect(isHttp2Request({ incoming: { httpVersionMajor: 2 } })).toBe(true)
	})
})
