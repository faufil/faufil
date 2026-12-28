import type { ZoneGeometry } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import type { PoiRow } from './dialogs'
import {
	EMPTY_POI_PANEL_FILTER,
	type FilterPoiPanelInput,
	filterPoiPanel,
	isPoiPanelFilterActive,
} from './poi-panel-filter'
import type { ZoneRow } from './zone-dialogs'

const POI_TYPE_A = 'poitype-a'
const POI_TYPE_B = 'poitype-b'
const ZONE_TYPE_A = 'zonetype-a'

function makePoi(overrides: Partial<PoiRow> = {}): PoiRow {
	return {
		id: 'poi-1',
		operationId: 'op-1',
		name: 'Pizzeria',
		poiTypeId: POI_TYPE_A,
		lat: 45,
		lon: 5,
		address: null,
		dangerous: false,
		createdByUserId: null,
		temporary: false,
		importBatchId: null,
		archivedAt: null,
		createdAt: '2026-01-01T00:00:00.000Z',
		updatedAt: '2026-01-01T00:00:00.000Z',
		...overrides,
	}
}

// A small square ring around (lat 45, lon 5), matching zoneGeometrySchema's closed-ring
// convention ([lon, lat] pairs, last point repeats the first).
function squareGeometry(center: { lat: number; lon: number }, halfSize: number): ZoneGeometry {
	const { lat, lon } = center
	return {
		type: 'Polygon',
		coordinates: [
			[
				[lon - halfSize, lat - halfSize],
				[lon + halfSize, lat - halfSize],
				[lon + halfSize, lat + halfSize],
				[lon - halfSize, lat + halfSize],
				[lon - halfSize, lat - halfSize],
			],
		],
	}
}

function makeZone(overrides: Partial<ZoneRow> = {}): ZoneRow {
	return {
		id: 'zone-1',
		operationId: 'op-1',
		name: 'Bois',
		type: 'information',
		zoneTypeId: ZONE_TYPE_A,
		geometry: squareGeometry({ lat: 45, lon: 5 }, 0.01),
		status: 'actif',
		importBatchId: null,
		archivedAt: null,
		createdAt: '2026-01-01T00:00:00.000Z',
		updatedAt: '2026-01-01T00:00:00.000Z',
		...overrides,
	}
}

const VIEW_CENTER = { lat: 45, lon: 5 }
// Bounds tight around VIEW_CENTER — anything more than ~0.05° away falls outside.
const TIGHT_BOUNDS = { north: 45.05, south: 44.95, east: 5.05, west: 4.95 }
const FAR_AWAY = { lat: 50, lon: 10 }

function run(overrides: Partial<FilterPoiPanelInput> = {}) {
	return filterPoiPanel({
		pois: [],
		zones: [],
		filter: EMPTY_POI_PANEL_FILTER,
		mapBounds: TIGHT_BOUNDS,
		viewCenter: VIEW_CENTER,
		...overrides,
	})
}

describe('isPoiPanelFilterActive', () => {
	it('is false for the empty filter', () => {
		expect(isPoiPanelFilterActive(EMPTY_POI_PANEL_FILTER)).toBe(false)
	})

	it('is true once "Zones levées" is checked, even though it widens the list', () => {
		expect(isPoiPanelFilterActive({ ...EMPTY_POI_PANEL_FILTER, showRaisedZones: true })).toBe(true)
	})
})

describe('filterPoiPanel — search', () => {
	it('matches case- and accent-insensitively', () => {
		const poi = makePoi({ name: 'Café du Nord' })
		expect(
			run({ pois: [poi], filter: { ...EMPTY_POI_PANEL_FILTER, query: 'cafe' } }).items,
		).toEqual([expect.objectContaining({ poi })])
		expect(
			run({ pois: [poi], filter: { ...EMPTY_POI_PANEL_FILTER, query: 'CAFÉ' } }).items,
		).toEqual([expect.objectContaining({ poi })])
		expect(run({ pois: [poi], filter: { ...EMPTY_POI_PANEL_FILTER, query: 'sud' } }).items).toEqual(
			[],
		)
	})
})

describe('filterPoiPanel — type filter', () => {
	it('mixes POI types and Zone types on the same axis', () => {
		const poiA = makePoi({ id: 'poi-a', poiTypeId: POI_TYPE_A })
		const poiB = makePoi({ id: 'poi-b', name: 'Autre', poiTypeId: POI_TYPE_B })
		const zoneA = makeZone({ id: 'zone-a', zoneTypeId: ZONE_TYPE_A })

		const byPoiType = run({
			pois: [poiA, poiB],
			zones: [zoneA],
			filter: { ...EMPTY_POI_PANEL_FILTER, typeId: POI_TYPE_A },
		})
		expect(byPoiType.items).toEqual([expect.objectContaining({ poi: poiA })])

		const byZoneType = run({
			pois: [poiA, poiB],
			zones: [zoneA],
			filter: { ...EMPTY_POI_PANEL_FILTER, typeId: ZONE_TYPE_A },
		})
		expect(byZoneType.items).toEqual([expect.objectContaining({ zone: zoneA })])
	})
})

describe('filterPoiPanel — segments', () => {
	const poi = makePoi()
	const zone = makeZone()

	it('"all" keeps both kinds', () => {
		expect(run({ pois: [poi], zones: [zone] }).items).toHaveLength(2)
	})

	it('"points" keeps only POIs', () => {
		const result = run({
			pois: [poi],
			zones: [zone],
			filter: { ...EMPTY_POI_PANEL_FILTER, segment: 'points' },
		})
		expect(result.items).toEqual([expect.objectContaining({ kind: 'poi' })])
	})

	it('"zones" keeps only Zones', () => {
		const result = run({
			pois: [poi],
			zones: [zone],
			filter: { ...EMPTY_POI_PANEL_FILTER, segment: 'zones' },
		})
		expect(result.items).toEqual([expect.objectContaining({ kind: 'zone' })])
	})
})

describe('filterPoiPanel — dangerous', () => {
	it('keeps only dangerous POIs and lets no Zone through at all', () => {
		const dangerousPoi = makePoi({ id: 'poi-danger', dangerous: true })
		const safePoi = makePoi({ id: 'poi-safe', name: 'Autre', dangerous: false })
		const zone = makeZone()

		const result = run({
			pois: [dangerousPoi, safePoi],
			zones: [zone],
			filter: { ...EMPTY_POI_PANEL_FILTER, dangerousOnly: true },
		})
		expect(result.items).toEqual([expect.objectContaining({ poi: dangerousPoi })])
	})
})

describe('filterPoiPanel — Zones levées', () => {
	it('hides a levée Zone by default', () => {
		const raised = makeZone({ status: 'levé' })
		expect(run({ zones: [raised] }).items).toEqual([])
	})

	it('shows it once the filter is checked, badge-eligible', () => {
		const raised = makeZone({ status: 'levé' })
		const result = run({
			zones: [raised],
			filter: { ...EMPTY_POI_PANEL_FILTER, showRaisedZones: true },
		})
		expect(result.items).toEqual([expect.objectContaining({ zone: raised })])
	})
})

describe('filterPoiPanel — dans la vue / ailleurs sur la carte', () => {
	it('partitions a located POI inside/outside the bounds', () => {
		const inside = makePoi({ id: 'poi-in', lat: 45, lon: 5 })
		const outside = makePoi({ id: 'poi-out', name: 'Loin', lat: FAR_AWAY.lat, lon: FAR_AWAY.lon })
		const result = run({ pois: [inside, outside] })
		expect(result.groups?.inView).toEqual([expect.objectContaining({ poi: inside })])
		expect(result.groups?.elsewhere).toEqual([expect.objectContaining({ poi: outside })])
	})

	it('counts a Zone whose bbox engulfs the whole view as "dans la vue", no vertex required inside', () => {
		// A huge zone (way bigger than TIGHT_BOUNDS) centered on the view — none of its
		// four corners sit inside the tight bounds, but its bbox still overlaps them.
		const engulfing = makeZone({ id: 'zone-engulf', geometry: squareGeometry(VIEW_CENTER, 5) })
		const result = run({ zones: [engulfing] })
		expect(result.groups?.inView).toEqual([expect.objectContaining({ zone: engulfing })])
		expect(result.groups?.elsewhere).toEqual([])
	})

	it('sends a POI with no coordinates to "ailleurs", never "dans la vue", with no distance', () => {
		const unlocated = makePoi({ lat: null, lon: null })
		const result = run({ pois: [unlocated] })
		expect(result.groups?.inView).toEqual([])
		expect(result.groups?.elsewhere).toEqual([
			expect.objectContaining({ poi: unlocated, distanceMeters: null, inView: false }),
		])
	})

	it('"Limiter à la vue" drops the elsewhere group and its count', () => {
		const inside = makePoi({ id: 'poi-in', lat: 45, lon: 5 })
		const outside = makePoi({ id: 'poi-out', name: 'Loin', lat: FAR_AWAY.lat, lon: FAR_AWAY.lon })
		const result = run({
			pois: [inside, outside],
			filter: { ...EMPTY_POI_PANEL_FILTER, limitToView: true },
		})
		expect(result.groups?.elsewhere).toEqual([])
		expect(result.matchedCount).toBe(1)
	})

	it('sorts each group alphabetically (fr localeCompare)', () => {
		const zebra = makePoi({ id: 'poi-z', name: 'Zèbre', lat: 45, lon: 5 })
		const alpha = makePoi({ id: 'poi-a', name: 'Alpha', lat: 45, lon: 5 })
		const echo = makePoi({ id: 'poi-e', name: 'Écho', lat: 45, lon: 5 })
		const result = run({ pois: [zebra, alpha, echo] })
		expect(result.groups?.inView.map((item) => (item.kind === 'poi' ? item.poi.name : ''))).toEqual(
			['Alpha', 'Écho', 'Zèbre'],
		)
	})
})

describe('filterPoiPanel — counter', () => {
	it('totalCount counts every POI + Zone, raised included, regardless of filters', () => {
		const poi = makePoi()
		const raisedZone = makeZone({ status: 'levé' })
		const result = run({
			pois: [poi],
			zones: [raisedZone],
			filter: { ...EMPTY_POI_PANEL_FILTER, query: 'nomatch' },
		})
		expect(result.totalCount).toBe(2)
		expect(result.matchedCount).toBe(0)
	})

	it('matchedCount equals totalCount when nothing filters', () => {
		const poi = makePoi()
		const zone = makeZone()
		const result = run({ pois: [poi], zones: [zone] })
		expect(result.matchedCount).toBe(result.totalCount)
	})
})

describe('filterPoiPanel — mapBounds null', () => {
	it('produces a single ungrouped list, unsorted-by-view, no distance-less requirement broken', () => {
		const poi = makePoi()
		const zone = makeZone()
		const result = run({ pois: [poi], zones: [zone], mapBounds: null })
		expect(result.groups).toBeNull()
		expect(result.items).toHaveLength(2)
	})

	it('shows no distance even though a URL viewCenter exists — the camera itself is unknown', () => {
		const poi = makePoi()
		const result = run({ pois: [poi], mapBounds: null, viewCenter: VIEW_CENTER })
		expect(result.items).toEqual([expect.objectContaining({ distanceMeters: null })])
	})
})
