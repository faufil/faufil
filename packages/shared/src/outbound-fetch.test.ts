import { type Server, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { PhotonGeocodingProvider } from './geocoding'
import { type FetchLike, MATRIX_TIMEOUT_MS, REQUEST_TIMEOUT_MS } from './outbound-fetch'
import { OrsIsochroneProvider } from './reachable-area'
import { OrsRoutingProvider } from './routing'
import { OrsMatrixProvider } from './routing-matrix'
import { OrsRouteViaProvider } from './routing-via'

// An ORS or Photon that never answers gives `unavailable` once the deadline has
// passed, instead of holding the request for Node's 5 minutes.

// Never resolves: only the abort signal ends the call, the way a stuck server would.
const neverAnswers: FetchLike = (_url, init) =>
	new Promise((_resolve, reject) => {
		const signal = init?.signal
		if (!signal) return
		signal.addEventListener('abort', () => reject(signal.reason))
	})

const TEST_TIMEOUT_MS = 50
const from = { lat: 48.85, lon: 2.35 }
const to = { lat: 48.86, lon: 2.36 }

const calls: Record<string, (fetchImpl: FetchLike, timeoutMs: number) => Promise<unknown>> = {
	route: (fetchImpl, timeoutMs) =>
		new OrsRoutingProvider('http://ors', fetchImpl, timeoutMs).route({
			profile: 'vehicle',
			from,
			to,
			avoidPolygons: [],
		}),
	routeVia: (fetchImpl, timeoutMs) =>
		new OrsRouteViaProvider('http://ors', fetchImpl, timeoutMs).routeVia({
			profile: 'vehicle',
			points: [from, to],
			avoidPolygons: [],
		}),
	matrix: (fetchImpl, timeoutMs) =>
		new OrsMatrixProvider('http://ors', fetchImpl, undefined, timeoutMs).matrix({
			profile: 'vehicle',
			locations: [
				{ key: 'a', ...from },
				{ key: 'b', ...to },
			],
			avoidPolygons: [],
		}),
	isochrone: (fetchImpl, timeoutMs) =>
		new OrsIsochroneProvider('http://ors', fetchImpl, timeoutMs).isochrone({
			orsProfile: 'driving-car',
			from,
			minutes: 10,
		}),
	search: (fetchImpl, timeoutMs) =>
		new PhotonGeocodingProvider('http://photon', fetchImpl, timeoutMs).search({ query: 'Lyon' }),
	reverse: (fetchImpl, timeoutMs) =>
		new PhotonGeocodingProvider('http://photon', fetchImpl, timeoutMs).reverse(from),
}

describe('outbound calls to ORS and Photon', () => {
	it.each(Object.keys(calls))(
		'%s answers unavailable once its deadline has passed',
		async (name) => {
			const call = calls[name]
			if (!call) throw new Error(name)
			const startedAt = Date.now()
			await expect(call(neverAnswers, TEST_TIMEOUT_MS)).resolves.toEqual({ status: 'unavailable' })
			expect(Date.now() - startedAt).toBeLessThan(2_000)
		},
	)

	it('waits 10 s for a route, an area or an address, 30 s for a matrix', () => {
		expect(REQUEST_TIMEOUT_MS).toBe(10_000)
		expect(MATRIX_TIMEOUT_MS).toBe(30_000)
		expect(new OrsRoutingProvider('http://ors').timeoutMs).toBe(10_000)
		expect(new OrsRouteViaProvider('http://ors').timeoutMs).toBe(10_000)
		expect(new OrsIsochroneProvider('http://ors').timeoutMs).toBe(10_000)
		expect(new PhotonGeocodingProvider('http://photon').timeoutMs).toBe(10_000)
		expect(new OrsMatrixProvider('http://ors').timeoutMs).toBe(30_000)
	})

	describe('against a real server that sends its headers, then nothing', () => {
		let server: Server
		let baseUrl: string

		beforeAll(async () => {
			server = createServer((_request, response) => {
				response.writeHead(200, { 'Content-Type': 'application/json' })
				response.write('{"features":')
			})
			await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
			baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
		})

		afterAll(async () => {
			server.closeAllConnections()
			await new Promise((resolve) => server.close(resolve))
		})

		it('gives up on the body too', async () => {
			const provider = new OrsRoutingProvider(baseUrl, undefined, TEST_TIMEOUT_MS)
			const startedAt = Date.now()
			await expect(
				provider.route({ profile: 'vehicle', from, to, avoidPolygons: [] }),
			).resolves.toEqual({ status: 'unavailable' })
			expect(Date.now() - startedAt).toBeLessThan(2_000)
		})
	})
})
