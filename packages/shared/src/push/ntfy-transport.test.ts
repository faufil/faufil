import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { OutgoingAddressRefusedError, type Resolver } from '../net/outgoing-address'
import { createNtfyTransport } from './ntfy-transport'
import { checkUnifiedPushAddress, normalizeAllowedHosts, postToPushAddress } from './push-address'
import type { NotificationPayload } from './transport'

const payload: NotificationPayload = {
	code: 'ALERT_RAISED',
	operationId: 'op-1',
	logEntryId: 'log-1',
	level: '4',
	target: 'me',
	renderMode: 'alert',
	family: 'information',
}

type Received = { url: string; headers: http.IncomingHttpHeaders; body: string }

const redirects = (origin: string): Record<string, string> => ({
	'/redirect-to-private': 'http://192.168.1.20/up/x',
	'/redirect-to-private-name': 'https://private.example.test/up/x',
	'/redirect-to-listed': `${origin}/up/after-redirect`,
})

// A stand-in ntfy on the loopback: records what reaches it, answers by path.
let server: http.Server
let base: string
let received: Received[] = []

beforeAll(async () => {
	server = http.createServer((req, res) => {
		let body = ''
		req.on('data', (chunk) => {
			body += chunk
		})
		req.on('end', () => {
			received.push({ url: req.url ?? '', headers: req.headers, body })
			const location = redirects(base)[req.url ?? '']
			const status = /^\/status\/(\d+)/.exec(req.url ?? '')?.[1]
			if (location) res.writeHead(307, { location })
			else res.writeHead(status ? Number(status) : 200)
			res.end()
		})
	})
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
	base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(async () => {
	await new Promise((resolve) => server.close(resolve))
})

beforeEach(() => {
	received = []
})

// The loopback server is a listed host, as a self-hosted ntfy would be.
const listed = createNtfyTransport({ allowedHosts: ['127.0.0.1'], timeoutMs: 2000 })

// Any name resolves to a private address: no network needed to test the connect-time guard.
const resolvesPrivate: Resolver = async () => [{ address: '10.0.0.5', family: 4 }]

describe('createNtfyTransport, delivery', () => {
	it('POSTs the payload as JSON and reports delivered on 2xx', async () => {
		expect(await listed.deliver(`${base}/up/abc`, payload)).toBe('delivered')
		expect(received).toHaveLength(1)
		expect(received[0]?.url).toBe('/up/abc')
		expect(received[0]?.headers['content-type']).toBe('application/json')
		expect(received[0]?.body).toBe(JSON.stringify(payload))
		expect(listed.channel).toBe('unifiedpush')
	})

	it('sends the maximum ntfy priority for a critical payload only', async () => {
		await listed.deliver(`${base}/up/a`, { ...payload, renderMode: 'critical' })
		await listed.deliver(`${base}/up/b`, payload)
		expect(received[0]?.headers.priority).toBe('5')
		expect(received[1]?.headers.priority).toBeUndefined()
	})

	it('reports a gone endpoint (404/410) as dead so the dispatcher prunes it', async () => {
		expect(await listed.deliver(`${base}/status/404`, payload)).toBe('dead')
		expect(await listed.deliver(`${base}/status/410`, payload)).toBe('dead')
	})

	it('reports a transient failure as error (5xx or unreachable)', async () => {
		expect(await listed.deliver(`${base}/status/500`, payload)).toBe('error')
		const closed = http.createServer()
		await new Promise<void>((resolve) => closed.listen(0, '127.0.0.1', resolve))
		const port = (closed.address() as AddressInfo).port
		await new Promise((resolve) => closed.close(resolve))
		expect(await listed.deliver(`http://127.0.0.1:${port}/up/1`, payload)).toBe('error')
	})

	it('follows a redirect to a listed host, replaying the POST', async () => {
		expect(await listed.deliver(`${base}/redirect-to-listed`, payload)).toBe('delivered')
		expect(received.map((r) => r.url)).toEqual(['/redirect-to-listed', '/up/after-redirect'])
		expect(received[1]?.body).toBe(JSON.stringify(payload))
	})
})

describe('createNtfyTransport, refused addresses', () => {
	it('refuses the loopback when it is not listed, without sending anything', async () => {
		const unlisted = createNtfyTransport({ timeoutMs: 2000 })
		expect(await unlisted.deliver(`${base}/up/abc`, payload)).toBe('error')
		expect(await unlisted.deliver('https://127.0.0.1/up/abc', payload)).toBe('error')
		expect(received).toHaveLength(0)
	})

	it('refuses a private address', async () => {
		const unlisted = createNtfyTransport({ timeoutMs: 2000 })
		expect(await unlisted.deliver('https://192.168.1.20/up/abc', payload)).toBe('error')
	})

	it('refuses a name that resolves to a private address', async () => {
		const transport = createNtfyTransport({ resolve: resolvesPrivate, timeoutMs: 2000 })
		expect(await transport.deliver('https://ntfy.example.test/up/abc', payload)).toBe('error')
	})

	it('refuses a redirect to a private address or to a name that resolves to one', async () => {
		const transport = createNtfyTransport({
			allowedHosts: ['127.0.0.1'],
			resolve: resolvesPrivate,
			timeoutMs: 2000,
		})
		expect(await transport.deliver(`${base}/redirect-to-private`, payload)).toBe('error')
		expect(await transport.deliver(`${base}/redirect-to-private-name`, payload)).toBe('error')
	})
})

// The transport reports every failure as `error`; here the cause is pinned to the refusal,
// not to a DNS miss on a test name.
describe('postToPushAddress, the refusal is the cause', () => {
	const request = { headers: {}, body: '{}' }

	it('refuses at connect time a name that resolves to a private address', async () => {
		await expect(
			postToPushAddress('https://ntfy.example.test/up/x', request, {
				allowedHosts: normalizeAllowedHosts([]),
				resolve: resolvesPrivate,
			}),
		).rejects.toBeInstanceOf(OutgoingAddressRefusedError)
	})

	it('refuses a redirect to a private address and to a name resolving to one', async () => {
		const options = { allowedHosts: normalizeAllowedHosts(['127.0.0.1']), resolve: resolvesPrivate }
		for (const path of ['/redirect-to-private', '/redirect-to-private-name']) {
			await expect(postToPushAddress(`${base}${path}`, request, options)).rejects.toBeInstanceOf(
				OutgoingAddressRefusedError,
			)
		}
	})
})

describe('checkUnifiedPushAddress, at registration', () => {
	const none = normalizeAllowedHosts([])
	const lan = normalizeAllowedHosts([' NTFY ', '192.168.1.10', ''])

	it.each([
		'http://127.0.0.1/up/x',
		'https://127.0.0.1/up/x',
		'https://localhost/up/x',
		'https://10.0.0.1/up/x',
		'https://192.168.1.10/up/x',
		'https://[::1]/up/x',
		'http://ntfy.example.org/up/x',
		'https://user:pass@ntfy.example.org/up/x',
		'not a url',
	])('refuses %s with no listed host', (raw) => {
		expect(() => checkUnifiedPushAddress(raw, none)).toThrow()
	})

	it('accepts a public https address', () => {
		expect(checkUnifiedPushAddress('https://ntfy.sh/upAbc', none).listed).toBe(false)
	})

	it('accepts a listed host, private and over http', () => {
		expect(checkUnifiedPushAddress('http://ntfy/upAbc', lan).listed).toBe(true)
		expect(checkUnifiedPushAddress('http://192.168.1.10:8083/upAbc', lan).listed).toBe(true)
		expect(() => checkUnifiedPushAddress('http://192.168.1.11/upAbc', lan)).toThrow()
		const local = normalizeAllowedHosts(['ntfy.local'])
		expect(checkUnifiedPushAddress('http://ntfy.local:8083/upAbc', local).listed).toBe(true)
		expect(() => checkUnifiedPushAddress('ftp://ntfy.local/upAbc', local)).toThrow()
	})
})
