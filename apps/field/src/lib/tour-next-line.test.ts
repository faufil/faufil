import { describeTourNext } from './tour-next-line'
import { type TourHead, type TourPoint, type TourStopRow, buildTourView } from './tour-view'

// « Ensuite : … » under the destination on Moi (maquette 12).
const pois = new Map<string, TourPoint>(
	['Fumée aperçue', 'Citerne de Laval', 'Col du Rousset', 'Pas de l’Aiguille'].map(
		(name, index) => [`poi-${index}`, { id: `poi-${index}`, name, lat: 44.8, lon: 5.4 + index }],
	),
)
const rolling: TourHead = { poiId: 'poi-0', arrivedAt: null, dispatchId: 'dispatch-0' }
const reached: TourHead = { ...rolling, arrivedAt: '2026-12-27T10:00:00.000Z' }
const stop = (rank: number, poiId = `poi-${rank}`): TourStopRow => ({
	id: `stop-${rank}`,
	poiId,
	rank,
	pinned: false,
	createdByUserId: null,
})
const view = (head: TourHead | null, stops: TourStopRow[], wasTour = stops.length > 0) =>
	buildTourView({ head, stops, pois, myUserId: 'me', from: null, wasTour })

describe('describeTourNext', () => {
	it('names the point after the destination, with no second line when it is the last', () => {
		expect(describeTourNext(view(rolling, [stop(1)]))).toEqual({
			name: 'Citerne de Laval',
			moreCount: 0,
		})
	})

	it('counts the points after the next one', () => {
		expect(describeTourNext(view(rolling, [stop(1), stop(2), stop(3)]))).toEqual({
			name: 'Citerne de Laval',
			moreCount: 2,
		})
	})

	it('keeps the line once the destination is reached and a point waits', () => {
		expect(describeTourNext(view(reached, [stop(1), stop(2)]))).toEqual({
			name: 'Citerne de Laval',
			moreCount: 1,
		})
	})

	it('shows the line when the destination ended and points still wait', () => {
		expect(describeTourNext(view(null, [stop(1)]))?.name).toBe('Citerne de Laval')
	})

	it('shows nothing with 0 points after the destination (the last leg)', () => {
		expect(describeTourNext(view(rolling, [], true))).toBeNull()
	})

	it('shows nothing once the Tournée is finished', () => {
		expect(describeTourNext(view(reached, [], true))).toBeNull()
	})

	it('shows nothing without a Tournée', () => {
		expect(describeTourNext(view(null, []))).toBeNull()
		expect(describeTourNext(view(rolling, [], false))).toBeNull()
	})

	it('gives no name for a POI the phone does not know', () => {
		expect(describeTourNext(view(rolling, [stop(1, 'poi-gone'), stop(2)]))).toEqual({
			name: null,
			moreCount: 1,
		})
	})
})
