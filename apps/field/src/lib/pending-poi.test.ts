import {
	type PendingPoi,
	type PendingPoiType,
	beginPendingPoi,
	failPendingPoi,
	pendingPoiMarkers,
	reconcilePendingPois,
	settlePendingPoi,
} from './pending-poi'
import type { PoiCreationPayload } from './poi-creation-flow'

const payload: PoiCreationPayload = {
	name: 'Point de rassemblement',
	poiTypeId: 'type-1',
	lat: 48.85,
	lon: 2.35,
	dangerous: false,
}
const poiType: PendingPoiType = { icon: 'Flag', color: '#1d4ed8', name: 'Point d’eau' }
const DANGEROUS = '#dc2626'

function begin(payloadOverride: Partial<PoiCreationPayload> = {}, clientId = 'c1'): PendingPoi[] {
	return beginPendingPoi([], clientId, { ...payload, ...payloadOverride }, poiType, DANGEROUS)
}

// The provisional marker's whole job is to make creation feel instant without ever
// showing a POI that does not exist. Both halves of that are decisions, so both are here.
describe('beginPendingPoi', () => {
	it('produces a marker at the aimed position with the entered name', () => {
		expect(begin()[0]).toMatchObject({
			clientId: 'c1',
			name: 'Point de rassemblement',
			lat: 48.85,
			lon: 2.35,
			status: 'sending',
		})
	})

	// The one POI where a mistake matters most must not be the one that looks ordinary
	// while it is being created.
	it('tints a dangerous POI with the danger color, not the type color', () => {
		expect(begin({ dangerous: true })[0]?.color).toBe(DANGEROUS)
		expect(begin({ dangerous: false })[0]?.color).toBe(poiType.color)
	})

	it('keeps the payload so a retry needs no re-entry', () => {
		expect(begin()[0]?.payload).toEqual(payload)
	})

	// Two taps in quick succession are two points, not one overwritten by the other.
	it('keeps concurrent creations as distinct markers', () => {
		const first = begin({}, 'c1')
		const both = beginPendingPoi(first, 'c2', { ...payload, name: 'Second' }, poiType, DANGEROUS)

		expect(both).toHaveLength(2)
		expect(both.map((p) => p.clientId)).toEqual(['c1', 'c2'])
	})
})

describe('the provisional marker outliving its own success', () => {
	// The heart of the no-flicker criterion. Dropping the marker when the mutation
	// resolves leaves a gap until the list refetches — in the exact spot the user is
	// watching, which reads as "it failed".
	it('keeps the marker on the map after the server answers', () => {
		const settled = settlePendingPoi(begin(), 'c1', 'server-poi-1')

		expect(settled).toHaveLength(1)
		expect(settled[0]).toMatchObject({ status: 'settling', createdPoiId: 'server-poi-1' })
	})

	it('drops it only once the real POI is in the rendered set', () => {
		const settled = settlePendingPoi(begin(), 'c1', 'server-poi-1')

		// Refetch has not landed yet — the stand-in must hold.
		expect(reconcilePendingPois(settled, new Set(['some-other-poi']))).toHaveLength(1)
		// Now the real one is drawn: no duplicate may remain.
		expect(reconcilePendingPois(settled, new Set(['server-poi-1']))).toHaveLength(0)
	})

	// A marker still in flight has no server id at all and must never be swept by a
	// refetch that happens to arrive mid-request.
	it('never drops a marker that is still sending', () => {
		expect(reconcilePendingPois(begin(), new Set(['server-poi-1', 'anything']))).toHaveLength(1)
	})
})

describe('failPendingPoi', () => {
	// Leaving it would be a POI that looks created and is not — precisely the failure this
	// ticket removes.
	it('removes the provisional marker and reports what to retry', () => {
		const { pendings, failure } = failPendingPoi(begin(), 'c1')

		expect(pendings).toHaveLength(0)
		expect(failure).toEqual({
			clientId: 'c1',
			name: 'Point de rassemblement',
			payload,
			// The retry redraws the same marker, and the sheet that knew the Type is gone.
			poiType,
		})
	})

	it('touches only the marker that failed', () => {
		const both = beginPendingPoi(begin({}, 'c1'), 'c2', payload, poiType, DANGEROUS)
		const { pendings } = failPendingPoi(both, 'c1')

		expect(pendings.map((p) => p.clientId)).toEqual(['c2'])
	})

	it('reports no failure for a marker that is already gone', () => {
		expect(failPendingPoi([], 'c1').failure).toBeNull()
	})
})

describe('pendingPoiMarkers', () => {
	// Enforced by construction rather than by a check at each call site: tap handling and
	// destination assignment are both keyed on `poiId`, so a marker that has none cannot
	// be reached by either.
	it('carries no server id, so a provisional marker cannot be tapped or dispatched', () => {
		const [marker] = pendingPoiMarkers(settlePendingPoi(begin(), 'c1', 'server-poi-1'))

		expect(marker).not.toHaveProperty('poiId')
		expect(marker).not.toHaveProperty('createdPoiId')
		expect(marker).toMatchObject({ clientId: 'c1', name: 'Point de rassemblement' })
	})
})
