import { mkdtemp, readFile, rm } from 'node:fs/promises'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { LayerImportError } from '@faufil/domain'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createSafeFetcher, parseOutgoingUrl, publicAddressPolicy } from './ssrf'

const limits = { maxBytes: 1_000_000, timeoutMs: 3000 }

describe('parseOutgoingUrl', () => {
	it.each([
		'http://192.168.1.20/',
		'http://localhost',
		'http://localhost:3000/x',
		'http://api.localhost/',
		'http://printer.local/',
		'http://169.254.169.254/latest/meta-data/',
		'http://[::1]/',
		'http://127.1/',
		'http://2130706433/',
		'http://0x7f.0.0.1/',
		'https://user:pass@example.com/',
		'ftp://example.com/file',
		'file:///etc/passwd',
		'gopher://example.com',
		'not a url',
	])('refuses %s', (raw) => {
		expect(() => parseOutgoingUrl(raw)).toThrow(LayerImportError)
		try {
			parseOutgoingUrl(raw)
		} catch (error) {
			expect((error as LayerImportError).code).toBe('address-refused')
		}
	})

	it('accepts a public address', () => {
		expect(parseOutgoingUrl('https://example.com/data.geojson').hostname).toBe('example.com')
		expect(parseOutgoingUrl('http://8.8.8.8/data').hostname).toBe('8.8.8.8')
	})
})

describe('safe fetcher against the real policy', () => {
	let server: http.Server
	let base: string
	let dir: string

	beforeAll(async () => {
		dir = await mkdtemp(join(tmpdir(), 'ssrf-test-'))
		server = http.createServer((req, res) => {
			if (req.url === '/redirect-to-metadata') {
				res.writeHead(302, { location: 'http://169.254.169.254/latest/meta-data/' })
				res.end()
			} else if (req.url === '/redirect-to-private') {
				res.writeHead(302, { location: 'http://192.168.1.20/' })
				res.end()
			} else if (req.url === '/redirect-to-localhost') {
				res.writeHead(302, { location: 'http://localhost/' })
				res.end()
			} else {
				res.writeHead(200, { 'content-type': 'application/json' })
				res.end('{"ok":true}')
			}
		})
		await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
		base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
	})

	afterAll(async () => {
		await new Promise((resolve) => server.close(resolve))
		await rm(dir, { recursive: true, force: true })
	})

	it('refuses the server itself and the loopback, as an address and as a name', async () => {
		const fetcher = createSafeFetcher()
		await expect(fetcher.toBuffer({ url: `${base}/` }, limits)).rejects.toMatchObject({
			code: 'address-refused',
		})
		await expect(fetcher.toBuffer({ url: 'http://localhost/' }, limits)).rejects.toMatchObject({
			code: 'address-refused',
		})
	})

	it('refuses a name that resolves to a private address, whatever the name', async () => {
		// `localtest.me` style names resolve to 127.0.0.1; /etc/hosts has `localhost` only,
		// so exercise the connect-time guard through the policy instead of the network.
		const fetcher = createSafeFetcher(() => false)
		await expect(fetcher.toBuffer({ url: 'http://example.com/' }, limits)).rejects.toBeInstanceOf(
			LayerImportError,
		)
	})

	it('follows a redirect only to an allowed address', async () => {
		// Policy that lets the loopback test server through but nothing else.
		const loopbackOnly = createSafeFetcher((ip) => ip === '127.0.0.1')
		const ok = await loopbackOnly.toBuffer({ url: `${base}/data` }, limits)
		expect(ok.body.toString()).toBe('{"ok":true}')

		for (const path of [
			'/redirect-to-metadata',
			'/redirect-to-private',
			'/redirect-to-localhost',
		]) {
			await expect(loopbackOnly.toBuffer({ url: `${base}${path}` }, limits)).rejects.toMatchObject({
				code: 'address-refused',
			})
		}
	})

	it('writes to a file and stops past the size cap', async () => {
		const fetcher = createSafeFetcher((ip) => ip === '127.0.0.1')
		const destination = join(dir, 'out.json')
		const result = await fetcher.toFile({ url: `${base}/data` }, destination, limits)
		expect(result.bytes).toBe(11)
		expect(await readFile(destination, 'utf8')).toBe('{"ok":true}')

		await expect(
			fetcher.toFile({ url: `${base}/data` }, join(dir, 'small.json'), { ...limits, maxBytes: 5 }),
		).rejects.toMatchObject({ code: 'too-large' })
	})

	it('gives up on a source that never answers, without blocking', async () => {
		const silent = http.createServer(() => {
			// never answers
		})
		await new Promise<void>((resolve) => silent.listen(0, '127.0.0.1', resolve))
		const url = `http://127.0.0.1:${(silent.address() as AddressInfo).port}/`
		const fetcher = createSafeFetcher((ip) => ip === '127.0.0.1')
		const started = Date.now()
		await expect(
			fetcher.toBuffer({ url }, { maxBytes: 1000, timeoutMs: 300 }),
		).rejects.toMatchObject({
			code: 'timeout',
		})
		expect(Date.now() - started).toBeLessThan(2000)
		silent.closeAllConnections()
		await new Promise((resolve) => silent.close(resolve))
	})

	it('own addresses are refused by the default policy', () => {
		expect(publicAddressPolicy('127.0.0.1')).toBe(false)
	})
})
