import { describe, expect, it } from 'vitest'

import {
	NO_TEAM,
	type ProposalInput,
	buildProposalView,
	filterMoyens,
	filterPois,
	poiChoices,
	proposalGeoJSON,
} from './distribution-selection'
import { type MoyenInput, moyenRows } from './moyen-rows'

const moyen = (id: string, over: Partial<MoyenInput> = {}): MoyenInput => ({
	id,
	name: id,
	profile: 'pedestrian',
	teamId: null,
	statusId: 's-ok',
	statusCode: 'available',
	statusLabel: 'Disponible',
	...over,
})
const poi = (id: string, name: string, over = {}) => ({
	id,
	name,
	address: null,
	poiTypeId: 't1',
	dangerous: false,
	...over,
})
const tours = [{ assetId: 'a', head: { poiId: 'p1' }, stops: [{ poiId: 'p2' }] }]

describe('moyenRows', () => {
	it('blocks Pause and Hors service and counts the current Tournée', () => {
		const rows = moyenRows(
			[
				moyen('a'),
				moyen('b', { statusCode: 'unavailable' }),
				moyen('c', { statusCode: 'out_of_service' }),
			],
			[...tours, { assetId: 'c', head: { poiId: 'p9' }, stops: [] }],
		)
		expect(rows.map((row) => [row.blocked, row.tourSize, row.enRouteOnly])).toEqual([
			[false, 2, false],
			[true, 0, false],
			[true, 1, true],
		])
	})

	it('filters on profile, Équipe and status together', () => {
		const rows = moyenRows(
			[
				moyen('a', { teamId: 'e1' }),
				moyen('b', { profile: 'vehicle' }),
				moyen('c', { statusId: 's-other' }),
			],
			[],
		)
		const ids = (filter: Parameters<typeof filterMoyens>[1]) =>
			filterMoyens(rows, filter).map((row) => row.id)
		expect(ids({ profile: 'vehicle', teamId: '', statusId: '' })).toEqual(['b'])
		expect(ids({ profile: '', teamId: 'e1', statusId: '' })).toEqual(['a'])
		expect(ids({ profile: '', teamId: NO_TEAM, statusId: 's-ok' })).toEqual(['b'])
	})
})

describe('poiChoices and filterPois', () => {
	const choices = poiChoices(
		[
			poi('p3', 'Roselière', { address: 'Chemin des Îles' }),
			poi('p2', 'Plage', { dangerous: true }),
			poi('p1', 'Observatoire', { poiTypeId: 't2' }),
		],
		tours,
	)
	const filter = {
		query: '',
		state: 'all' as const,
		typeIds: new Set<string>(),
		dangerousOnly: false,
	}
	const ids = (over: object) => filterPois(choices, { ...filter, ...over }).map((c) => c.id)

	it('derives the state from the Tournées', () => {
		expect(choices.map((choice) => [choice.id, choice.state])).toEqual([
			['p1', 'enRoute'],
			['p2', 'planned'],
			['p3', 'free'],
		])
	})

	it('filters on state, Type, danger, and an accent-blind name or address', () => {
		expect(ids({ state: 'free' })).toEqual(['p3'])
		expect(ids({ state: 'freeAndPlanned' })).toEqual(['p2', 'p3'])
		expect(ids({ typeIds: new Set(['t2']) })).toEqual(['p1'])
		expect(ids({ dangerousOnly: true })).toEqual(['p2'])
		expect(ids({ query: 'iles' })).toEqual(['p3'])
	})
})

describe('buildProposalView', () => {
	const at = new Date('2026-12-21T10:00:00Z').getTime()
	const proposal: ProposalInput = {
		tours: [
			{
				assetId: 'a',
				stops: [
					{ poiId: 'p2', pinned: true, eta: new Date(at + 60_000).toISOString(), change: 'kept' },
					{
						poiId: 'p3',
						pinned: false,
						eta: new Date(at + 120_000).toISOString(),
						change: 'added',
					},
				],
				removedPoiIds: [],
				totalDurationSeconds: 120,
				totalDistanceMeters: 1000,
			},
			{
				assetId: 'b',
				stops: [],
				removedPoiIds: ['p3', 'p4'],
				totalDurationSeconds: 0,
				totalDistanceMeters: 0,
			},
		],
		unassigned: [{ poiId: 'p4', reason: 'unreachable' }],
		excluded: [{ assetId: 'c', reason: 'paused' }],
	}
	const view = buildProposalView(proposal, {
		assetNames: new Map([
			['a', 'Alpha'],
			['b', 'Bravo'],
			['c', 'Charlie'],
		]),
		pois: new Map([
			['p2', { name: 'Plage', lat: 45, lon: 5 }],
			['p3', { name: 'Roselière', lat: 46, lon: 6 }],
			['p4', { name: 'Parking', lat: null, lon: null }],
		]),
		heads: new Map([['a', { name: 'Observatoire', eta: at, position: { lat: 44, lon: 4 } }]]),
	})

	it('puts the locked head first and marks a POI taken from another Moyen as moved', () => {
		expect(view.cards).toHaveLength(1)
		expect(view.cards[0].points.map((p) => [p.name, p.enRoute, p.pinned, p.change])).toEqual([
			['Observatoire', true, false, null],
			['Plage', false, true, null],
			['Roselière', false, false, 'moved'],
		])
	})

	it('sums up the end time, the distance and the changes, and names what was left out', () => {
		expect(view.poiCount).toBe(3)
		expect(view.estimatedEnd).toBe(at + 120_000)
		expect(view.distanceMeters).toBe(1000)
		// p3 moved, p4 dropped.
		expect(view.changeCount).toBe(2)
		expect(view.unassigned[0].name).toBe('Parking')
		expect(view.excluded[0].name).toBe('Charlie')
	})

	it('draws one line per Moyen from its position through its points', () => {
		const geojson = proposalGeoJSON(
			view.cards,
			new Map([['a', { lat: 43, lon: 3 }]]),
			new Map([['a', '#123456']]),
		)
		expect(geojson.features[0].geometry.coordinates).toEqual([
			[3, 43],
			[4, 44],
			[5, 45],
			[6, 46],
		])
		expect(geojson.features[0].properties.color).toBe('#123456')
	})
})
