import type { TourLeg } from '@faufil/domain'
import type TestRenderer from 'react-test-renderer'
import { act } from 'react-test-renderer'

import { MARKER_SOURCE_ID } from '../lib/marker-feature'
import { GeoJSONSource, mockData, readingFixture, renderMapScreen } from './MapScreen.test-harness'
import {
	ROLLING,
	byId,
	serverAnswers,
	setUpTourSuite,
	stopRow,
	texts,
	tourOf,
} from './MapScreen.test-tour'

// The Tournée drawn on the map: its legs by the paths, the ranks on its POI, what is
// left on the strip, the next POI's card, and the figures of each step in the sheet.
setUpTourSuite()

const geometry = {
	type: 'LineString' as const,
	coordinates: [
		[4.85, 45.75],
		[4.86, 45.76],
	] as [number, number][],
}

function leg(poiId: string, minutes: number, meters: number, ascent: number | null): TourLeg {
	return {
		poiId,
		status: 'ok',
		geometry,
		distanceMeters: meters,
		durationSeconds: minutes * 60,
		ascentMeters: ascent,
		steps: [],
	}
}

const noPath = (poiId: string): TourLeg => ({
	...leg(poiId, 0, 0, null),
	status: 'unreachable',
	geometry: null,
	distanceMeters: null,
	durationSeconds: null,
})

function setTour(head: typeof ROLLING, legs: TourLeg[] | null) {
	const tour = {
		...tourOf(head, [stopRow('stop-1', 'poi-2', 1), stopRow('stop-2', 'poi-3', 2)]),
		legs,
	}
	mockData.tours = [tour]
}

function sourceData(renderer: TestRenderer.ReactTestRenderer, id: string) {
	const source = renderer.root.findAllByType(GeoJSONSource).find((el) => el.props.id === id)
	return source?.props.data as GeoJSON.FeatureCollection | undefined
}

const ranks = (renderer: TestRenderer.ReactTestRenderer) =>
	(sourceData(renderer, MARKER_SOURCE_ID)?.features ?? [])
		.filter((feature) => feature.properties?.tourRank)
		.map((feature) => [feature.properties?.poiId, feature.properties?.tourRank])

describe('MapScreen, le tracé de la Tournée', () => {
	it('draws the planned legs, numbers their POI and says what is left', async () => {
		setTour(null, [leg('poi-2', 23, 680, 84), leg('poi-3', 99, 2700, 386)])
		const { renderer } = await renderMapScreen(readingFixture())

		const trace = sourceData(renderer, 'tour-trace-source')
		expect(trace?.features.map((feature) => feature.properties?.kind)).toEqual(['route', 'route'])
		expect(ranks(renderer)).toEqual([
			['poi-2', '1'],
			['poi-3', '2'],
		])
		expect(texts(renderer)).toContain('Tournée|2 points · 3,4 km · 2 h 02')
		// The next POI's card, by the paths.
		expect(texts(renderer)).toMatch(/Suivant · 680 m · 23 min/)
	})

	it('reads each step in the sheet, and its totals', async () => {
		setTour(null, [leg('poi-2', 23, 680, 84), noPath('poi-3')])
		const { renderer } = await renderMapScreen(readingFixture())
		await act(() => byId(renderer, 'tour-strip')[0]?.props.onPress())

		const all = texts(renderer)
		expect(all).toContain('Roselière nord|680 m · 23 min · +84 m')
		expect(all).toMatch(/Héronnière\|Aucun chemin · \d+ m en ligne droite/)
		expect(all).toMatch(/Au moins \d+ m · 23 min/)
		const label = renderer.root.findAll(
			(node) =>
				typeof node.type !== 'string' &&
				node.props.accessibilityLabel === 'Étape 1, Roselière nord, 680 m, 23 min, +84 m',
		)
		expect(label.length).toBeGreaterThan(0)
		const kinds = sourceData(renderer, 'tour-trace-source')?.features.map((f) => f.properties?.kind)
		expect(kinds).toEqual(['route', 'noPath'])
	})

	it('fills the rank of the POI driven to, and hides the totals while a leg is computed', async () => {
		setTour(ROLLING, null)
		const { renderer } = await renderMapScreen(readingFixture())

		expect(sourceData(renderer, 'tour-trace-source')?.features).toEqual([])
		const current = sourceData(renderer, MARKER_SOURCE_ID)?.features.find(
			(feature) => feature.properties?.tourCurrent,
		)
		expect(current?.properties?.poiId).toBe('poi-1')
		expect(texts(renderer)).toMatch(/Tournée\|3 points(\||$)/)
	})

	it('follows a change made at the PC without a restart', async () => {
		setTour(null, [leg('poi-2', 23, 680, 84), leg('poi-3', 99, 2700, 386)])
		const { renderer, queryClient } = await renderMapScreen(readingFixture())

		const moved = {
			...tourOf(null, [stopRow('stop-2', 'poi-3', 1)]),
			legs: [leg('poi-3', 30, 1500, 0)],
		}
		mockData.tours = [moved]
		await serverAnswers(queryClient)

		expect(ranks(renderer)).toEqual([['poi-3', '1']])
		expect(texts(renderer)).toContain('Tournée|1 point · 1,5 km · 30 min')
		expect(sourceData(renderer, 'tour-trace-source')?.features).toHaveLength(1)
	})

	it('outlines a number in the color of its POI Type, after a Type change at the PC', async () => {
		setTour(null, [leg('poi-2', 23, 680, 84), leg('poi-3', 99, 2700, 386)])
		const { renderer, queryClient } = await renderMapScreen(readingFixture())
		const colorOf = (poiId: string) =>
			sourceData(renderer, MARKER_SOURCE_ID)?.features.find((f) => f.properties?.poiId === poiId)
				?.properties?.iconColor
		expect(colorOf('poi-2')).toBe('#dc2626')

		const [type] = mockData.poiTypes
		if (!type) throw new Error('harness has no POI type fixture')
		const green = { ...type, id: 'poi-type-2', color: '#16a34a' }
		await act(() => {
			queryClient.setQueryData(['poiTypes'], [type, green])
			queryClient.setQueryData(
				['pois'],
				mockData.pois.map((poi) => (poi.id === 'poi-2' ? { ...poi, poiTypeId: green.id } : poi)),
			)
		})

		expect(colorOf('poi-2')).toBe('#16a34a')
		expect(colorOf('poi-3')).toBe('#dc2626')
	})
})
