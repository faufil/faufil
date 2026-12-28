import { spawnSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { auth, pool } from '@faufil/db'
import { type Context, appRouter, createCallerFactory } from '@faufil/shared'
import { Hono } from 'hono'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createLayerImportRoutes } from './routes'
import { createLayerImportService } from './service'
import { createSafeFetcher } from './ssrf'
import {
	GML_2_POINTS,
	SERVICE_EXCEPTION,
	WFS_1_0_CAPABILITIES,
	WFS_2_0_CAPABILITIES,
} from './wfs-fixtures'

// Importing from a WFS the way the ONF one of Carmen answers (1.0.0, GML2 only,
// EPSG:2154), against a real GDAL and fake servers.
const hasGdal = spawnSync('ogr2ogr', ['--version']).status === 0
if (!hasGdal && process.env.CI) throw new Error('GDAL (ogr2ogr) is required for these tests')

const createCaller = createCallerFactory(appRouter)

const MODERN_FEATURES = JSON.stringify({
	type: 'FeatureCollection',
	features: [
		{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [2, 48] } },
	],
})

// The ONF WFS of Carmen: 1.0.0 only, GML2, and a service exception for anything else.
function answerOnf(params: Map<string, string>, answer: (status: number, body: string) => void) {
	if (params.get('request') === 'GetCapabilities') return answer(200, WFS_1_0_CAPABILITIES)
	if (params.get('version') !== '1.0.0' || params.has('outputformat')) {
		return answer(200, SERVICE_EXCEPTION.replace('TYPENAME', 'OUTPUTFORMAT'))
	}
	const layer = params.get('typename')
	if (layer === 'PRS_FR') return answer(200, GML_2_POINTS)
	return answer(200, layer === 'EMPTY' ? '' : SERVICE_EXCEPTION)
}

// The fake servers of this file, one per path.
function answerRemote(url: URL, res: http.ServerResponse) {
	const params = new Map([...url.searchParams].map(([key, value]) => [key.toLowerCase(), value]))
	const answer = (status: number, body: string) => {
		res.writeHead(status, { 'content-type': 'text/xml' })
		res.end(body)
	}
	if (url.pathname === '/onf/wfs') return answerOnf(params, answer)
	if (url.pathname === '/modern/wfs') {
		if (params.get('request') === 'GetCapabilities') return answer(200, WFS_2_0_CAPABILITIES)
		res.writeHead(200, { 'content-type': 'application/json' })
		return res.end(MODERN_FEATURES)
	}
	if (url.pathname === '/refuses/wfs') return answer(500, 'boom')
	res.writeHead(404)
	res.end()
}

describe.skipIf(!hasGdal)('WFS import by address', () => {
	let work: string
	let remote: http.Server
	let base: string
	let hits: string[]
	let userId: string
	let operationId: string
	let cookie: string
	let service: ReturnType<typeof createLayerImportService>

	beforeAll(async () => {
		work = await mkdtemp(join(tmpdir(), 'wfs-import-test-'))
		service = createLayerImportService({
			fetcher: createSafeFetcher((ip) => ip === '127.0.0.1'),
			layersDir: join(work, 'layers'),
			workRoot: join(work, 'jobs'),
		})
		hits = []
		remote = http.createServer((req, res) => {
			hits.push(req.url ?? '')
			answerRemote(new URL(req.url ?? '/', 'http://x'), res)
		})
		await new Promise<void>((resolve) => remote.listen(0, '127.0.0.1', resolve))
		base = `http://127.0.0.1:${(remote.address() as AddressInfo).port}`

		const email = `wfs-import-${crypto.randomUUID()}@example.test`
		const password = 'correct-horse-battery-staple'
		const signUp = await auth.api.signUpEmail({ body: { email, password, name: 'Wfs Import' } })
		userId = signUp.user.id
		const signIn = await auth.api.signInEmail({ body: { email, password }, asResponse: true })
		cookie = (signIn.headers.get('set-cookie') ?? '').split(';')[0] as string
		const session = await auth.api.getSession({ headers: new Headers({ cookie }) })
		const ctx = { session } as Context
		const org = await createCaller(ctx).organization.create({
			name: 'Wfs Import Org',
			tag: `WI-${crypto.randomUUID()}`,
		})
		const operation = await createCaller(ctx).operation.create({
			name: 'Wfs Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		operationId = operation.id
	}, 120_000)

	afterAll(async () => {
		await service.dispose()
		await new Promise((resolve) => {
			remote.closeAllConnections()
			remote.close(resolve)
		})
		await rm(work, { recursive: true, force: true })
		await pool.end()
	})

	const summarize = (path: string, typeName: string) =>
		service.summarizeUrl({
			operationId,
			userId,
			source: { url: `${base}${path}`, format: 'wfs', typeName },
		})

	it('reads a WFS 1.0.0 that only offers GML2, in Lambert 93, with the parameter typeName', async () => {
		hits.length = 0
		const { summary } = await summarize('/onf/wfs', 'PRS_FR')
		expect(summary.format).toBe('wfs')
		expect(summary.validCount).toBe(2)
		expect(summary.crs.epsg).toBe(2154)
		expect(summary.byGeometry.point).toBe(2)
		// The extent is in WGS84: Paris, not Lambert metres.
		expect(summary.extent?.[0]).toBeGreaterThan(2)
		expect(summary.extent?.[0]).toBeLessThan(3)
		const request = hits.find((hit) => hit.includes('GetFeature')) ?? ''
		expect(request).toContain('typeName=PRS_FR')
		expect(request).toContain('version=1.0.0')
		expect(request).not.toMatch(/typeNames|outputFormat/)
		// The projection is not asked for: the server only offers EPSG:2154.
		expect(request).not.toContain('srsName')
	}, 120_000)

	it('keeps asking GeoJSON of a server that offers it', async () => {
		hits.length = 0
		const { summary } = await summarize('/modern/wfs', 'ns:points')
		expect(summary.validCount).toBe(1)
		const request = hits.find((hit) => hit.includes('GetFeature')) ?? ''
		expect(request).toContain('typeNames=ns%3Apoints')
		expect(request).toContain('outputFormat=application%2Fjson')
		expect(request).toContain('srsName=EPSG%3A4326')
	}, 120_000)

	it('says what is wrong with an address, never "file unreadable"', async () => {
		await expect(summarize('/onf/wfs', 'NOPE')).rejects.toMatchObject({
			code: 'unknown-layer',
			message: expect.stringContaining("TYPENAME 'NOPE' doesn't exist"),
		})
		await expect(summarize('/onf/wfs', 'EMPTY')).rejects.toMatchObject({ code: 'empty-response' })
		await expect(summarize('/refuses/wfs', 'x')).rejects.toMatchObject({ code: 'unreachable' })
		await expect(
			service.summarizeUrl({
				operationId,
				userId,
				source: { url: 'http://127.0.0.1:9/wfs', format: 'wfs', typeName: 'x' },
			}),
		).rejects.toMatchObject({ code: 'unreachable' })
		await expect(
			service.summarizeUrl({
				operationId,
				userId,
				source: { url: `${base}/onf/wfs`, format: 'wfs', typeName: 'x', version: '2.0.0' },
			}),
		).rejects.toMatchObject({ code: 'unsupported-output' })
	}, 120_000)

	it('HTTP /inspect: Admin and Éditeur only, refused addresses answer 400', async () => {
		const app = new Hono().route('/api/layer-import', createLayerImportRoutes(service))
		const post = (body: unknown, headers: Record<string, string> = { cookie }) =>
			app.request('/api/layer-import/inspect', {
				method: 'POST',
				headers: { 'content-type': 'application/json', ...headers },
				body: JSON.stringify(body),
			})
		expect((await post({ operationId, url: `${base}/onf/wfs` }, {})).status).toBe(401)
		const ok = await post({ operationId, url: `${base}/onf/wfs` })
		expect(ok.status).toBe(200)
		expect(await ok.json()).toMatchObject({ format: 'wfs', layers: [{ name: 'PRS_FR' }, {}] })
		const refused = await post({ operationId, url: 'http://169.254.169.254/wfs' })
		expect(refused.status).toBe(400)
		expect(await refused.json()).toMatchObject({ error: 'address-refused' })
		expect((await post({ operationId, url: '' })).status).toBe(400)
	}, 60_000)
})
