import { type LocationChoicesInput, resolveLocationChoices } from './location-choices'

const HERE = { lat: 44.68, lon: 5.45 }
const NEAR = { lat: 44.681, lon: 5.45 } // ~110 m north
const FAR = { lat: 44.7, lon: 5.45 } // ~2.2 km north
const READ_AT = new Date('2026-12-28T15:03:00Z')

function input(overrides: Partial<LocationChoicesInput> = {}): LocationChoicesInput {
	return {
		query: '',
		reading: { ...HERE, capturedAt: READ_AT },
		isPaused: false,
		ownAssetId: 'own',
		pois: [],
		positions: [],
		roster: [],
		locale: 'fr',
		...overrides,
	}
}

const poi = (id: string, name: string, at: { lat: number; lon: number }) => ({
	id,
	name,
	icon: 'Droplets',
	poiTypeId: 't1',
	...at,
})

const position = (assetId: string, name: string, at: { lat: number; lon: number }) => ({
	assetId,
	assetName: name,
	icon: 'Car',
	color: '#123456',
	...at,
	lastCapturedAt: '2026-12-28T15:01:00.000Z',
})

describe('resolveLocationChoices — Ma position', () => {
	it('joins the cached reading as « self », with its own time', () => {
		expect(resolveLocationChoices(input()).self).toEqual({
			location: { kind: 'self', ...HERE, positionAt: READ_AT.toISOString() },
			disabled: null,
		})
	})

	it('is greyed during a Pause, even with a reading', () => {
		expect(resolveLocationChoices(input({ isPaused: true })).self).toEqual({
			location: null,
			disabled: 'paused',
		})
	})

	it('is greyed without a reading', () => {
		expect(resolveLocationChoices(input({ reading: null })).self).toEqual({
			location: null,
			disabled: 'noPosition',
		})
	})
})

describe('resolveLocationChoices — POIs', () => {
	it('lists the nearest first, frozen with name, icon and coordinates', () => {
		const { pois } = resolveLocationChoices(
			input({ pois: [poi('far', 'Abri', FAR), poi('near', 'Citerne', NEAR)] }),
		)
		expect(pois.map((row) => row.location.id)).toEqual(['near', 'far'])
		expect(pois[0]?.location).toEqual({
			kind: 'poi',
			id: 'near',
			name: 'Citerne',
			icon: 'Droplets',
			...NEAR,
		})
		expect(pois[0]?.distanceMeters).toBeGreaterThan(100)
	})

	it('sorts by name without a reading', () => {
		const { pois } = resolveLocationChoices(
			input({ reading: null, pois: [poi('b', 'Bergerie', NEAR), poi('a', 'Abri', FAR)] }),
		)
		expect(pois.map((row) => row.location.name)).toEqual(['Abri', 'Bergerie'])
		expect(pois[0]?.distanceMeters).toBeNull()
	})

	it('filters by name, ignoring case', () => {
		const { pois } = resolveLocationChoices(
			input({ query: 'citer', pois: [poi('a', 'Abri', FAR), poi('c', 'Citerne', NEAR)] }),
		)
		expect(pois.map((row) => row.location.id)).toEqual(['c'])
	})
})

describe('resolveLocationChoices — Moyens', () => {
	it('lists the Moyens with a position, nearest first, frozen with their reading time', () => {
		const { assets } = resolveLocationChoices(
			input({ positions: [position('far', '4x4', FAR), position('near', 'Binôme', NEAR)] }),
		)
		expect(assets.map((row) => row.id)).toEqual(['near', 'far'])
		expect(assets[0]).toMatchObject({
			name: 'Binôme',
			icon: 'Car',
			disabled: null,
			seenAt: new Date('2026-12-28T15:01:00.000Z'),
			location: {
				kind: 'asset',
				id: 'near',
				name: 'Binôme',
				icon: 'Car',
				...NEAR,
				positionAt: '2026-12-28T15:01:00.000Z',
			},
		})
	})

	it('leaves out the person’s own Moyen: « Ma position » stands for it', () => {
		const { assets } = resolveLocationChoices(input({ positions: [position('own', 'Moi', NEAR)] }))
		expect(assets).toEqual([])
	})

	it('greys a Moyen in Pause, and one with no position, after the others', () => {
		const { assets } = resolveLocationChoices(
			input({
				positions: [position('paused', 'Drone', NEAR), position('ok', 'VTT', FAR)],
				roster: [
					{
						assetId: 'paused',
						assetName: 'Drone',
						assetTypeIcon: 'Plane',
						statusCode: 'unavailable',
					},
					{ assetId: 'none', assetName: 'Cavalier', assetTypeIcon: 'Horse', statusCode: null },
					{ assetId: 'ok', assetName: 'VTT', assetTypeIcon: 'Bike', statusCode: 'available' },
				],
			}),
		)
		expect(assets.map((row) => [row.id, row.disabled])).toEqual([
			['ok', null],
			['none', 'noPosition'],
			['paused', 'paused'],
		])
		expect(assets.find((row) => row.id === 'paused')?.location).toBeNull()
		expect(assets.find((row) => row.id === 'none')?.icon).toBe('Horse')
	})

	it('greys a Moyen in Pause that nobody crews, from its own status', () => {
		const paused = { ...position('drone', 'Drone', NEAR), statusCode: 'unavailable' }
		const { assets } = resolveLocationChoices(input({ positions: [paused] }))
		expect(assets[0]).toMatchObject({ disabled: 'paused', location: null })
	})

	it('counts a Moyen crewed by two people once', () => {
		const row = { assetId: 'a', assetName: 'Binôme', assetTypeIcon: 'Footprints', statusCode: null }
		const { assets } = resolveLocationChoices(input({ roster: [row, row] }))
		expect(assets).toHaveLength(1)
	})
})

describe('resolveLocationChoices — coordinates', () => {
	it('offers the typed coordinates as a point, and still filters by name', () => {
		const choices = resolveLocationChoices(
			input({ query: '44.69120, 5.44310', pois: [poi('a', 'Abri', FAR)] }),
		)
		expect(choices.point).toEqual({ kind: 'point', lat: 44.6912, lon: 5.4431 })
		expect(choices.pois).toEqual([])
	})

	it('offers no point for a name', () => {
		expect(resolveLocationChoices(input({ query: 'Citerne' })).point).toBeNull()
	})
})
