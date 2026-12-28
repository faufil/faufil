import { describe, expect, it, vi } from 'vitest'

import {
	PhotonGeocodingProvider,
	parsePhotonFeatures,
	parsePhotonReverseFeature,
	unavailableGeocodingProvider,
} from './geocoding'

// A minimal Photon GeoJSON FeatureCollection (coordinates are [lon, lat]).
const photonBody = {
	type: 'FeatureCollection',
	features: [
		{
			geometry: { type: 'Point', coordinates: [2.2945, 48.8584] },
			properties: {
				name: 'Tour Eiffel',
				osm_value: 'attraction',
				city: 'Paris',
				state: 'Île-de-France',
				country: 'France',
			},
		},
		{
			geometry: { type: 'Point', coordinates: [2.3364, 48.8606] },
			properties: { housenumber: '99', street: 'Rue de Rivoli', city: 'Paris', country: 'France' },
		},
	],
}

describe('parsePhotonFeatures', () => {
	it('maps Photon GeoJSON features to results ([lon,lat] → lat/lon, name/type/context)', () => {
		const results = parsePhotonFeatures(photonBody)
		expect(results).toEqual([
			{
				label: 'Tour Eiffel',
				lat: 48.8584,
				lon: 2.2945,
				type: 'attraction',
				context: 'Paris, Île-de-France, France',
			},
			{
				label: '99 Rue de Rivoli',
				lat: 48.8606,
				lon: 2.3364,
				type: null,
				context: 'Paris, France',
			},
		])
	})

	it('returns null for a body that is not a FeatureCollection (→ unavailable)', () => {
		expect(parsePhotonFeatures(null)).toBeNull()
		expect(parsePhotonFeatures('nope')).toBeNull()
		expect(parsePhotonFeatures({})).toBeNull()
	})

	it('drops individual malformed / unnamed features without failing the batch', () => {
		const results = parsePhotonFeatures({
			features: [
				{ geometry: { coordinates: ['x', 'y'] }, properties: { name: 'bad coords' } },
				{ geometry: { coordinates: [1, 2] }, properties: {} }, // no name
				{ geometry: { coordinates: [3, 4] }, properties: { name: 'Good' } },
			],
		})
		expect(results).toEqual([{ label: 'Good', lat: 4, lon: 3, type: null, context: null }])
	})
})

describe('PhotonGeocodingProvider.search', () => {
	it('GETs {baseUrl}/api with q/limit and the focus bias, and maps the results', async () => {
		const fetchMock = vi.fn(
			async (_url: Parameters<typeof fetch>[0]) =>
				new Response(JSON.stringify(photonBody), { status: 200 }),
		)
		const provider = new PhotonGeocodingProvider('http://photon:2322', fetchMock as typeof fetch)

		const result = await provider.search({
			query: 'eiffel',
			limit: 5,
			focus: { lat: 48.85, lon: 2.35 },
		})

		expect(result).toEqual({ status: 'ok', results: expect.arrayContaining([]) })
		if (result.status === 'ok') expect(result.results[0].label).toBe('Tour Eiffel')
		const url = String(fetchMock.mock.calls[0]?.[0])
		expect(url).toContain('http://photon:2322/api?')
		expect(url).toContain('q=eiffel')
		expect(url).toContain('limit=5')
		expect(url).toContain('lat=48.85')
		expect(url).toContain('lon=2.35')
	})

	it('never throws — a non-ok status, a network error, or an unparseable body → unavailable', async () => {
		const notOk = new PhotonGeocodingProvider(
			'http://photon:2322',
			(async () => new Response(null, { status: 502 })) as typeof fetch,
		)
		expect(await notOk.search({ query: 'x' })).toEqual({ status: 'unavailable' })

		const throws = new PhotonGeocodingProvider('http://photon:2322', (async () => {
			throw new Error('ECONNREFUSED')
		}) as typeof fetch)
		expect(await throws.search({ query: 'x' })).toEqual({ status: 'unavailable' })

		const badBody = new PhotonGeocodingProvider(
			'http://photon:2322',
			(async () => new Response('<html>not json</html>', { status: 200 })) as typeof fetch,
		)
		expect(await badBody.search({ query: 'x' })).toEqual({ status: 'unavailable' })
	})
})

describe('parsePhotonReverseFeature', () => {
	it('composes an address from the first feature, same buildLabel/buildContext logic as search', () => {
		const body = {
			type: 'FeatureCollection',
			features: [
				{
					geometry: { type: 'Point', coordinates: [2.3364, 48.8606] },
					properties: {
						housenumber: '99',
						street: 'Rue de Rivoli',
						city: 'Paris',
						country: 'France',
					},
				},
			],
		}
		expect(parsePhotonReverseFeature(body)).toBe('99 Rue de Rivoli, Paris, France')
	})

	it('falls back to just the label, or just the context, when the other is absent', () => {
		expect(
			parsePhotonReverseFeature({
				features: [{ geometry: { coordinates: [0, 0] }, properties: { name: 'Le Grand Colon' } }],
			}),
		).toBe('Le Grand Colon')
		expect(
			parsePhotonReverseFeature({
				features: [{ geometry: { coordinates: [0, 0] }, properties: { city: 'Paris' } }],
			}),
		).toBe('Paris')
	})

	it('returns null for no feature, an empty collection, or an unrecognizable body', () => {
		expect(parsePhotonReverseFeature({ features: [] })).toBeNull()
		expect(parsePhotonReverseFeature(null)).toBeNull()
		expect(parsePhotonReverseFeature('nope')).toBeNull()
		// A found place with no name/street/city/state/country at all (a col, a
		// clearing) composes to null — same "no address" outcome as `unavailable`.
		expect(
			parsePhotonReverseFeature({
				features: [{ geometry: { coordinates: [0, 0] }, properties: {} }],
			}),
		).toBeNull()
	})
})

describe('PhotonGeocodingProvider.reverse', () => {
	it('GETs {baseUrl}/reverse with lat/lon and maps the first feature to an address', async () => {
		const fetchMock = vi.fn(
			async (_url: Parameters<typeof fetch>[0]) =>
				new Response(
					JSON.stringify({
						features: [
							{
								geometry: { coordinates: [2.35, 48.85] },
								properties: { name: 'Tour Eiffel', city: 'Paris', country: 'France' },
							},
						],
					}),
					{ status: 200 },
				),
		)
		const provider = new PhotonGeocodingProvider('http://photon:2322', fetchMock as typeof fetch)

		const result = await provider.reverse({ lat: 48.85, lon: 2.35 })

		expect(result).toEqual({ status: 'ok', address: 'Tour Eiffel, Paris, France' })
		const url = String(fetchMock.mock.calls[0]?.[0])
		expect(url).toContain('http://photon:2322/reverse?')
		expect(url).toContain('lat=48.85')
		expect(url).toContain('lon=2.35')
	})

	it('never throws — a non-ok status, a network error, an unparseable body, or no feature → unavailable', async () => {
		const notOk = new PhotonGeocodingProvider(
			'http://photon:2322',
			(async () => new Response(null, { status: 502 })) as typeof fetch,
		)
		expect(await notOk.reverse({ lat: 0, lon: 0 })).toEqual({ status: 'unavailable' })

		const throws = new PhotonGeocodingProvider('http://photon:2322', (async () => {
			throw new Error('ECONNREFUSED')
		}) as typeof fetch)
		expect(await throws.reverse({ lat: 0, lon: 0 })).toEqual({ status: 'unavailable' })

		const badBody = new PhotonGeocodingProvider(
			'http://photon:2322',
			(async () => new Response('<html>not json</html>', { status: 200 })) as typeof fetch,
		)
		expect(await badBody.reverse({ lat: 0, lon: 0 })).toEqual({ status: 'unavailable' })

		const noFeature = new PhotonGeocodingProvider(
			'http://photon:2322',
			(async () => new Response(JSON.stringify({ features: [] }), { status: 200 })) as typeof fetch,
		)
		expect(await noFeature.reverse({ lat: 0, lon: 0 })).toEqual({ status: 'unavailable' })
	})
})

describe('unavailableGeocodingProvider', () => {
	it('always resolves to unavailable (no geocoder configured)', async () => {
		expect(await unavailableGeocodingProvider.search({ query: 'x' })).toEqual({
			status: 'unavailable',
		})
		expect(await unavailableGeocodingProvider.reverse({ lat: 0, lon: 0 })).toEqual({
			status: 'unavailable',
		})
	})
})
