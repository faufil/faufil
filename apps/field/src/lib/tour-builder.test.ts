import { hasPlannedStops, lastAddedStop, tapOutcome } from './tour-builder'

const mine = {
	assetId: 'asset-mine',
	head: { poiId: 'poi-head' },
	stops: [{ id: 'stop-1', poiId: 'poi-1' }],
}
const other = { assetId: 'asset-other', head: null, stops: [{ id: 'stop-9', poiId: 'poi-9' }] }

describe('tapOutcome', () => {
	it('adds a POI that is in no Tournée', () => {
		expect(tapOutcome([mine, other], 'asset-mine', 'poi-free', new Set())).toBe('add')
	})

	it('changes nothing for a POI already planned, in progress or on its way', () => {
		expect(tapOutcome([mine], 'asset-mine', 'poi-1', new Set())).toBe('inMine')
		expect(tapOutcome([mine], 'asset-mine', 'poi-head', new Set())).toBe('inMine')
		expect(tapOutcome([mine], 'asset-mine', 'poi-free', new Set(['poi-free']))).toBe('inMine')
	})

	it("refuses a POI of another Moyen's Tournée", () => {
		expect(tapOutcome([mine, other], 'asset-mine', 'poi-9', new Set())).toBe('inOther')
	})
})

describe('lastAddedStop', () => {
	it('takes back the last point added here', () => {
		expect(lastAddedStop(['a', 'b'], ['old', 'a', 'pc', 'b'])).toBe('b')
	})

	it('skips a point the PC removed meanwhile, and never takes one added before', () => {
		expect(lastAddedStop(['a', 'b'], ['old', 'a'])).toBe('a')
		expect(lastAddedStop([], ['old'])).toBeNull()
	})
})

describe('hasPlannedStops', () => {
	it('counts planned POI only: a trip in progress alone is no Tournée', () => {
		expect(hasPlannedStops([mine], 'asset-mine')).toBe(true)
		expect(hasPlannedStops([{ ...mine, stops: [] }], 'asset-mine')).toBe(false)
		expect(hasPlannedStops([other], 'asset-mine')).toBe(false)
	})
})
