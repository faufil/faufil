import type { ZoneGeometry } from '@faufil/domain'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { OrsIsochroneProvider } from './reachable-area'

// The Zone d'accès asks ORS for an isochrone that avoids zones; the zone théorique
// (reachable-area.test.ts) never does.
const zone: ZoneGeometry = {
	type: 'Polygon',
	coordinates: [
		[
			[5.2, 45.2],
			[5.3, 45.2],
			[5.3, 45.3],
			[5.2, 45.2],
		],
	],
}
const query = { orsProfile: 'foot-walking', from: { lat: 45, lon: 5 }, minutes: 10 }
const cannotBuild = () =>
	Response.json(
		{ error: { code: 3099, message: 'Unable to build an isochrone map.' } },
		{ status: 500 },
	)

beforeEach(() => {
	vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
	vi.restoreAllMocks()
})

describe('OrsIsochroneProvider with zones to avoid', () => {
	it('sends them as options.avoid_polygons', async () => {
		const fetchImpl = vi.fn(async () => Response.json({ features: [{ geometry: zone }] }))
		const provider = new OrsIsochroneProvider('http://ors', fetchImpl)
		expect(await provider.isochrone({ ...query, avoidPolygons: [zone] })).toEqual({
			status: 'ok',
			polygon: zone,
		})
		const init = (fetchImpl.mock.calls[0] as unknown[] | undefined)?.[1] as RequestInit
		expect(JSON.parse(String(init.body)).options).toEqual({ avoid_polygons: zone })
	})

	it('sends no options without them', async () => {
		const fetchImpl = vi.fn(async () => Response.json({ features: [{ geometry: zone }] }))
		await new OrsIsochroneProvider('http://ors', fetchImpl).isochrone(query)
		const init = (fetchImpl.mock.calls[0] as unknown[] | undefined)?.[1] as RequestInit
		expect(JSON.parse(String(init.body))).not.toHaveProperty('options')
	})

	it('flags ORS 3099 only when zones were avoided', async () => {
		const provider = new OrsIsochroneProvider('http://ors', async () => cannotBuild())
		expect(await provider.isochrone({ ...query, avoidPolygons: [zone] })).toEqual({
			status: 'unavailable',
			cannotBuild: true,
		})
		expect(await provider.isochrone(query)).toEqual({ status: 'unavailable' })
	})
})
