import { buildMarkerFeatureCollection } from './marker-feature'
import { withTourMarks } from './tour-marker'

const poi = {
	id: 'poi-1',
	name: 'Ferme',
	lat: 45.75,
	lon: 4.85,
	icon: 'Flag' as const,
	color: '#7e22ce',
	hasActiveAssignment: false,
}

describe('withTourMarks — the rank of a POI of the Tournée', () => {
	const collection = buildMarkerFeatureCollection(
		[],
		[poi, { ...poi, id: 'poi-2', hasActiveAssignment: true }, { ...poi, id: 'poi-3' }],
		true,
		true,
	)

	it('carries the rank, the one driven to, and its Type color over the dispatch amber', () => {
		const marks = new Map([
			['poi-1', { rank: 3, current: false, color: '#7e22ce' }],
			['poi-2', { rank: 2, current: true, color: '#7e22ce' }],
		])
		const marked = withTourMarks(collection, marks)
		expect(marked.features.map((feature) => feature.properties)).toEqual([
			expect.objectContaining({ tourRank: '3', tourCurrent: false, iconColor: '#7e22ce' }),
			expect.objectContaining({ tourRank: '2', tourCurrent: true, iconColor: '#7e22ce' }),
			expect.not.objectContaining({ tourRank: expect.anything() }),
		])
	})

	it('gives the same collection back without a Tournée', () => {
		expect(withTourMarks(collection, new Map())).toBe(collection)
	})
})
