import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import TestRenderer, { act } from 'react-test-renderer'

import type { FieldOutboxApi } from '../hooks/useFieldOutbox'
import type { MyTour } from '../hooks/useMyTour'
import { takeTourSheetRequest } from '../lib/tour-sheet-request'
import { type TourHead, type TourPoint, type TourStopRow, buildTourView } from '../lib/tour-view'
import { DestinationSection } from './DestinationSection'
import { MissionBanner } from './MissionBanner'
import { Text } from './Text'

// Maquette 12: the Tournée's next point under Moi's destination banner. The Tournée
// itself (`useMyTour`, kept live by `tour.changed`) is tested on its own; here, what Moi
// draws from it.
let mockTour: MyTour
jest.mock('../hooks/useMyTour', () => ({ useMyTour: () => mockTour }))
jest.mock('../hooks/useDestinationProgress', () => ({
	useDestinationProgress: () => ({
		poiType: { icon: 'Flame', color: '#f00', name: 'Feu' },
		distanceLabel: '2,6 km',
		etaLabel: '35 min',
	}),
}))
jest.mock('./PoiDestinationSheet', () => ({ PoiDestinationSheet: () => null }))

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})
afterEach(() => {
	takeTourSheetRequest()
})

const pois = new Map<string, TourPoint>(
	['Fumée aperçue', 'Citerne de Laval', 'Col du Rousset', 'Pas de l’Aiguille'].map(
		(name, index) => [`poi-${index}`, { id: `poi-${index}`, name, lat: 44.8, lon: 5.4 }],
	),
)
const rolling: TourHead = { poiId: 'poi-0', arrivedAt: null, dispatchId: 'dispatch-0' }
const stop = (rank: number, poiId = `poi-${rank}`): TourStopRow => ({
	id: `stop-${rank}`,
	poiId,
	rank,
	pinned: false,
	createdByUserId: null,
})
function tour(head: TourHead | null, stops: TourStopRow[], assetId: string | null = 'asset-1') {
	const view = buildTourView({ head, stops, pois, myUserId: 'me', from: null, wasTour: true })
	return { assetId, view, stopIds: [], change: null, dismissChange: () => {} }
}

const destination = {
	id: 'dispatch-0',
	poiId: 'poi-0',
	poiName: 'Fumée aperçue, bois de Laval',
	poiTypeId: 'type-1',
	poiAddress: null,
	lat: 44.8,
	lon: 5.4,
	acknowledgedAt: '2026-12-27T10:00:00.000Z',
	arrivedAt: null,
} as never

let renderer: TestRenderer.ReactTestRenderer
const onViewRoute = jest.fn()
function element(withDestination = true) {
	return createElement(
		I18nextProvider,
		{ i18n },
		createElement(DestinationSection, {
			operationId: 'op-1',
			destination: withDestination ? destination : null,
			lastReading: null,
			outbox: {} as FieldOutboxApi,
			canUnassign: true,
			onViewRoute,
			onLocatePoi: () => {},
		}),
	)
}
async function render(withDestination = true) {
	await act(async () => {
		renderer = TestRenderer.create(element(withDestination))
	})
}
const texts = () =>
	renderer.root
		.findAllByType(Text)
		.map((node) => [node.props.children].flat().join(''))
		.join('|')
const line = () =>
	renderer.root.findAll(
		(node) => node.props.testID === 'me-tour-next' && typeof node.props.onPress === 'function',
	)

describe('Moi, the Tournée after the destination', () => {
	it('shows « Ensuite » and « Puis 2 autres points » in one card with the destination', async () => {
		mockTour = tour(rolling, [stop(1), stop(2), stop(3)])
		await render()
		expect(texts()).toContain('Ensuite : Citerne de Laval|Puis 2 autres points')
		expect(renderer.root.findByType(MissionBanner).props.embedded).toBe(true)
	})

	it('has no second line with a single point after the destination', async () => {
		mockTour = tour(rolling, [stop(1)])
		await render()
		expect(texts()).toContain('Ensuite : Citerne de Laval')
		expect(texts()).not.toContain('Puis')
	})

	it('leaves the destination banner alone without a point after it', async () => {
		mockTour = tour(rolling, [])
		await render()
		expect(line()).toHaveLength(0)
		expect(renderer.root.findByType(MissionBanner).props.embedded).toBe(false)
	})

	it('names a POI the phone does not know « POI inconnu »', async () => {
		mockTour = tour(rolling, [stop(1, 'poi-gone')])
		await render()
		expect(texts()).toContain('Ensuite : POI inconnu')
	})

	it('shows the line alone when the destination ended and a point waits', async () => {
		mockTour = tour(null, [stop(1), stop(2)])
		await render(false)
		expect(texts()).toContain('Ensuite : Citerne de Laval|Puis 1 autre point')
		expect(renderer.root.findAllByType(MissionBanner)).toHaveLength(0)
	})

	it('follows a change of the Tournée without a relaunch', async () => {
		mockTour = tour(rolling, [stop(1)])
		await render()
		mockTour = tour(rolling, [stop(2), stop(3)])
		await act(async () => renderer.update(element()))
		expect(texts()).toContain('Ensuite : Col du Rousset|Puis 1 autre point')
	})

	it('opens the map with its Tournée sheet', async () => {
		mockTour = tour(rolling, [stop(1)])
		await render()
		await act(async () => line()[0]?.props.onPress())
		expect(onViewRoute).toHaveBeenCalled()
		expect(takeTourSheetRequest()).toBe(true)
	})
})
