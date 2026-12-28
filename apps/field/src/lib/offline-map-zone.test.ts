import { type OfflineMapCardState, offlineMapCardState } from './offline-map-card'
import { type OfflinePackMetadata, buildOfflinePackMetadata } from './offline-map-pack'
import { distanceToZoneLabel, offlineZoneView, zoneSizeLabel } from './offline-map-zone'

const DIE = { west: 5.3, south: 44.7, east: 5.46, north: 44.81 }
const PACK = buildOfflinePackMetadata('op-1', 'Veille', DIE, 0, 'ign-plan')
const COMPLETE = {
	state: 'complete' as const,
	percentage: 100,
	completedTileSize: 1,
	completedResourceSize: 1,
}

const toDownload: OfflineMapCardState = { kind: 'to-download', styleId: 'ign-plan', large: false }

describe('offlineZoneView', () => {
	it('without a Pack: the Périmètre, tagged « À télécharger »', () => {
		const view = offlineZoneView(toDownload, null, DIE)
		expect(view).toMatchObject({ bounds: DIE, missing: [], tag: { kind: 'to-download' } })
	})

	it('with a Pack: its own bounds, not the Périmètre', () => {
		const state: OfflineMapCardState = {
			kind: 'downloading',
			styleId: 'ign-plan',
			percent: 45,
			sizeBytes: 0,
		}
		const moved = { ...DIE, west: 5.31 }
		const view = offlineZoneView(state, PACK, moved)
		expect(view?.bounds).toEqual(DIE)
		expect(view?.tag).toEqual({ kind: 'percent', percent: 45 })
	})

	it('Périmètre grown: the Pack framed, the rest hatched, measured on the Périmètre', () => {
		const grown = { ...DIE, east: 5.52 }
		const state: OfflineMapCardState = {
			kind: 'perimeter-changed',
			styleId: 'ign-plan',
			change: 'grown',
		}
		const view = offlineZoneView(state, PACK, grown)
		expect(view).toMatchObject({
			bounds: DIE,
			missing: [{ ...DIE, west: 5.46, east: 5.52 }],
			measured: grown,
			tag: { kind: 'downloaded' },
			showDistance: false,
		})
	})

	it('Périmètre shrunk: nothing hatched', () => {
		const state: OfflineMapCardState = {
			kind: 'perimeter-changed',
			styleId: 'ign-plan',
			change: 'shrunk',
		}
		expect(offlineZoneView(state, PACK, { ...DIE, east: 5.4 })?.missing).toEqual([])
	})

	it('Périmètre removed: the Pack, nothing hatched', () => {
		const state: OfflineMapCardState = {
			kind: 'perimeter-changed',
			styleId: 'ign-plan',
			change: 'removed',
		}
		expect(offlineZoneView(state, PACK, null)).toMatchObject({
			bounds: DIE,
			missing: [],
			measured: DIE,
		})
	})

	it('no zone to show: no Périmètre, or a raster basemap', () => {
		expect(offlineZoneView({ kind: 'no-perimeter' }, null, null)).toBeNull()
		expect(offlineZoneView({ kind: 'not-packable' }, null, DIE)).toBeNull()
		expect(offlineZoneView({ kind: 'loading' }, null, DIE)).toBeNull()
	})

	it('an old Pack without `mapStyleId` shows its zone, in « Rues »', () => {
		const { mapStyleId: _, ...old } = PACK
		const metadata: OfflinePackMetadata = old
		const state = offlineMapCardState({
			loaded: true,
			pack: { metadata, status: COMPLETE },
			error: null,
			perimeter: DIE,
			selectedStyleId: 'ign-plan',
			selectedPackable: true,
		})
		expect(state).toMatchObject({ kind: 'ready', styleId: 'streets' })
		expect(offlineZoneView(state, metadata, DIE)?.bounds).toEqual(DIE)
	})
})

describe('offlineMapCardState, Périmètre changed', () => {
	it('still updates, with nothing missing, when the Périmètre only shrank', () => {
		const state = offlineMapCardState({
			loaded: true,
			pack: { metadata: PACK, status: COMPLETE },
			error: null,
			perimeter: { ...DIE, east: 5.4 },
			selectedStyleId: 'streets',
			selectedPackable: true,
		})
		expect(state).toEqual({ kind: 'perimeter-changed', styleId: 'ign-plan', change: 'shrunk' })
	})
})

describe('zone labels', () => {
	it('size: whole km, one decimal under 10 km, in the language', () => {
		expect(zoneSizeLabel(DIE, 'fr')).toBe('13 × 12 km')
		expect(zoneSizeLabel({ west: 5.3, south: 44.7, east: 5.33, north: 44.72 }, 'fr')).toBe(
			'2,4 × 2,2 km',
		)
		expect(zoneSizeLabel({ west: 5.3, south: 44.7, east: 5.33, north: 44.72 }, 'en')).toBe(
			'2.4 × 2.2 km',
		)
	})

	it('distance: none inside, km outside', () => {
		expect(distanceToZoneLabel({ lat: 44.75, lon: 5.38 }, DIE, 'fr')).toBeNull()
		expect(distanceToZoneLabel({ lat: 44.75, lon: 5.511 }, DIE, 'fr')).toBe('4 km')
		expect(distanceToZoneLabel({ lat: 44.75, lon: 5.465 }, DIE, 'fr')).toBe('0,4 km')
	})
})
