import { Modal } from 'react-native'
import type TestRenderer from 'react-test-renderer'
import { act } from 'react-test-renderer'

import { TourBuilderSheet } from '../components/TourBuilderSheet'
import { recordTransport } from '../lib/liaison-store'
import {
	mockAddStopFn,
	mockCreatePoiFn,
	mockData,
	mockPoiDestinationSheet,
	mockRemoveStopFn,
	poiTypeFixture,
	readingFixture,
	renderMapScreen,
} from './MapScreen.test-harness'
import { tapPoiMarker } from './MapScreen.test-poi-tap'
import { byId, serverAnswers, setUpTourSuite, stopRow, texts, tourOf } from './MapScreen.test-tour'

// « Créer une tournée » (screen 5), « Nouvelle tournée » (6) and « Commencer une
// tournée » (7) of docs/design-refs/2634-tournee-mobile.
setUpTourSuite()
// `clearAllMocks` keeps an implementation: the quick-taps test leaves its answers pending.
afterEach(() => mockAddStopFn.mockImplementation(async () => ({ id: 'stop-new' })))

type Renderer = TestRenderer.ReactTestRenderer
type SheetBuilder = { open: boolean; start: (poiId: string) => void; tap: (poiId: string) => void }

async function press(renderer: Renderer, testID: string) {
	await act(async () => {
		byId(renderer, testID)[0]?.props.onPress()
		await Promise.resolve()
	})
}

async function openBuilder(renderer: Renderer) {
	await press(renderer, 'map-add-poi')
	await press(renderer, 'add-poi-create-tour')
}

// A closing sheet stays mounted while it slides away: what counts is whether it is shown.
const builderOpen = (renderer: Renderer) =>
	renderer.root.findAllByType(TourBuilderSheet)[0]?.props.visible === true
const addedPoiIds = () => mockAddStopFn.mock.calls.map(([input]) => input.poiId)
const lastPoiSheet = () =>
	mockPoiDestinationSheet.mock.calls.at(-1)?.[0] as {
		visible: boolean
		tourBuilder: SheetBuilder | null
	}
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))

describe('MapScreen, « Créer une tournée »', () => {
	it('opens « Nouvelle tournée » from « Ajouter un POI », and the first POI touched is its first point', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		await openBuilder(renderer)

		expect(builderOpen(renderer)).toBe(true)
		expect(byId(renderer, 'map-reticle')).toHaveLength(0) // nothing is being placed
		await tapPoiMarker(renderer, 'poi-2')
		await settle()

		expect(addedPoiIds()).toEqual(['poi-2'])
		expect(mockAddStopFn.mock.calls[0]?.[0]).toEqual({ assetId: 'asset-mine', poiId: 'poi-2' })
		expect(
			mockPoiDestinationSheet.mock.calls.some(([props]) => (props as { visible: boolean }).visible),
		).toBe(false)
	})

	it('sends ten quick taps one after the other, in the order of the gestures', async () => {
		const [first] = mockData.pois
		if (!first) throw new Error('no POI')
		const ids = Array.from({ length: 10 }, (_unused, index) => `poi-q${index}`)
		mockData.pois = ids.map((id) => ({ ...first, id }))
		const answers: (() => void)[] = []
		mockAddStopFn.mockImplementation(
			(input) =>
				new Promise((resolve) => answers.push(() => resolve({ id: `stop-${input.poiId}` }))),
		)
		const { renderer } = await renderMapScreen(readingFixture())
		await openBuilder(renderer)

		for (const id of ids) await tapPoiMarker(renderer, id)
		await settle()
		expect(addedPoiIds()).toEqual(['poi-q0']) // the others wait their turn

		for (let index = 0; index < ids.length; index++) {
			await act(async () => {
				answers[index]?.()
				await new Promise((resolve) => setTimeout(resolve, 0))
			})
		}
		expect(addedPoiIds()).toEqual(ids)
	})

	it('takes back only the last point added here, never one the PC added meanwhile', async () => {
		const { renderer, queryClient } = await renderMapScreen(readingFixture())
		await openBuilder(renderer)
		expect(byId(renderer, 'tour-builder-remove-last')[0]?.props.disabled).toBe(true)

		await tapPoiMarker(renderer, 'poi-2')
		await settle()
		// The PC puts poi-3 first while the crew builds: it shows at its own place.
		mockData.tours = [
			tourOf(null, [stopRow('stop-pc', 'poi-3', 1), stopRow('stop-new', 'poi-2', 2)]),
		]
		await serverAnswers(queryClient)
		expect(texts(renderer)).toContain('2 points')

		await press(renderer, 'tour-builder-remove-last')
		await settle()
		expect(mockRemoveStopFn).toHaveBeenCalledTimes(1)
		expect(mockRemoveStopFn.mock.calls[0]?.[0]).toEqual({ id: 'stop-new' })

		mockData.tours = [tourOf(null, [stopRow('stop-pc', 'poi-3', 1)])]
		await serverAnswers(queryClient)
		expect(byId(renderer, 'tour-builder-remove-last')[0]?.props.disabled).toBe(true)
	})

	it("says « Déjà dans une autre tournée » for a POI of another Moyen's Tournée, and changes nothing", async () => {
		mockData.tours = [tourOf(null, [stopRow('stop-9', 'poi-3', 1)], 'asset-other')]
		const { renderer } = await renderMapScreen(readingFixture())
		await openBuilder(renderer)

		await tapPoiMarker(renderer, 'poi-3')
		expect(texts(renderer)).toContain('Déjà dans une autre tournée')
		expect(mockAddStopFn).not.toHaveBeenCalled()

		// The server's own refusal, for a POI planned elsewhere since the last refresh.
		mockAddStopFn.mockRejectedValueOnce({ data: { code: 'CONFLICT' } })
		await tapPoiMarker(renderer, 'poi-2')
		await settle()
		expect(texts(renderer)).toContain('Déjà dans une autre tournée')
	})

	it('adds a POI placed with « Placer un nouveau point » once the server has it', async () => {
		const { renderer, queryClient } = await renderMapScreen(readingFixture())
		await openBuilder(renderer)

		await press(renderer, 'tour-builder-new-point')
		expect(builderOpen(renderer)).toBe(false) // the type choice and the reticle take its place
		expect(byId(renderer, 'add-poi-create-tour')).toHaveLength(0)
		await act(async () => {
			renderer.root
				.findByProps({ accessibilityLabel: poiTypeFixture().name, testID: 'add-poi-quick-type' })
				.props.onPress()
			await Promise.resolve()
		})
		await press(renderer, 'poi-form-submit')
		await settle()
		const created = (mockCreatePoiFn.mock.calls[0] as unknown as [{ id: string }])[0].id
		expect(mockAddStopFn).not.toHaveBeenCalled() // the server would not find it yet

		const [first] = mockData.pois
		await act(() => {
			queryClient.setQueryData(['pois'], [...mockData.pois, { ...first, id: created }])
		})
		await settle()
		expect(addedPoiIds()).toEqual([created])
		expect(builderOpen(renderer)).toBe(true)
	})

	it('is a sheet over the map, not a Modal: the SOS stays usable', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		await openBuilder(renderer)
		expect(renderer.root.findAllByType(Modal)).toHaveLength(0)
	})
})

describe('MapScreen, « Commencer une tournée » on a POI', () => {
	it('adds the POI and opens « Nouvelle tournée » in place of its sheet', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		await tapPoiMarker(renderer, 'poi-2')

		await act(() => lastPoiSheet().tourBuilder?.start('poi-2'))
		await settle()

		expect(addedPoiIds()).toEqual(['poi-2'])
		expect(lastPoiSheet().visible).toBe(false)
		expect(builderOpen(renderer)).toBe(true)
	})

	// The screen reader's way, without touching the map: the search opens a POI's sheet, and
	// « Ajouter à la tournée » there adds it to the Tournée being built.
	it('adds the POI from its sheet while « Nouvelle tournée » is open', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		await openBuilder(renderer)
		expect(lastPoiSheet().tourBuilder?.open).toBe(true)

		await act(() => lastPoiSheet().tourBuilder?.tap('poi-3'))
		await settle()
		expect(addedPoiIds()).toEqual(['poi-3'])
	})
})

describe('MapScreen, « Nouvelle tournée » with a screen reader', () => {
	// The map's controls make way for the sheet: its action opens the search, whose POI opens
	// the sheet that has « Ajouter à la tournée ».
	it('opens the map search from the sheet', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		await openBuilder(renderer)
		expect(byId(renderer, 'map-search-container')).toHaveLength(0)

		const sheet = byId(renderer, 'tour-builder-sheet')[0]
		expect(sheet?.props.accessibilityActions).toEqual([expect.objectContaining({ name: 'search' })])
		await act(() => sheet?.props.onAccessibilityAction({ nativeEvent: { actionName: 'search' } }))
		expect(byId(renderer, 'map-search-container').length).toBeGreaterThan(0)
	})
})

describe('MapScreen, who may build a Tournée', () => {
	it('hides « Créer une tournée » once the Moyen has a Tournée', async () => {
		mockData.tours = [tourOf(null, [stopRow('stop-1', 'poi-2', 1)])]
		const { renderer } = await renderMapScreen(readingFixture())
		await press(renderer, 'map-add-poi')
		expect(byId(renderer, 'add-poi-quick-type').length).toBeGreaterThan(0)
		expect(byId(renderer, 'add-poi-create-tour')).toHaveLength(0)
	})

	it('keeps a trip in progress first: the points go after it', async () => {
		mockData.tours = [tourOf({ id: 'dispatch-1', poiId: 'poi-1', arrivedAt: null }, [])]
		const { renderer } = await renderMapScreen(readingFixture())
		await openBuilder(renderer)
		await tapPoiMarker(renderer, 'poi-1') // the trip in progress: already in
		await tapPoiMarker(renderer, 'poi-2')
		await settle()
		expect(addedPoiIds()).toEqual(['poi-2'])
	})

	it('offers nothing when « Y aller » is off for a Membre', async () => {
		mockData.myRole = 'MEMBER'
		mockData.operation = { fieldPoiCreationEnabled: true, fieldPoiSelfAssignmentEnabled: false }
		const { renderer } = await renderMapScreen(readingFixture())
		await press(renderer, 'map-add-poi')
		expect(byId(renderer, 'add-poi-create-tour')).toHaveLength(0)
	})

	it('offers nothing to an Observateur', async () => {
		mockData.myRole = 'OBSERVER'
		const { renderer } = await renderMapScreen(readingFixture())
		await tapPoiMarker(renderer, 'poi-2')
		expect(lastPoiSheet().tourBuilder).toBeNull()
	})

	it('offers nothing without a Moyen', async () => {
		mockData.myCurrentAssignment = null
		const { renderer } = await renderMapScreen(readingFixture())
		await press(renderer, 'map-add-poi')
		expect(byId(renderer, 'add-poi-create-tour')).toHaveLength(0)
		await press(renderer, 'add-poi-close')
		await tapPoiMarker(renderer, 'poi-2')
		expect(lastPoiSheet().tourBuilder).toBeNull()
	})

	it('greys « Créer une tournée » without network, and a point refused offline gets no number', async () => {
		recordTransport(false)
		const { renderer } = await renderMapScreen(readingFixture())
		await press(renderer, 'map-add-poi')
		expect(byId(renderer, 'add-poi-create-tour')[0]?.props.disabled).toBe(true)
		expect(texts(renderer)).toContain('Pas de réseau')

		// The Liaison drops once the sheet is open.
		await act(() => recordTransport(true))
		await press(renderer, 'add-poi-create-tour')
		await act(() => recordTransport(false))
		await tapPoiMarker(renderer, 'poi-2')
		await settle()
		expect(mockAddStopFn).not.toHaveBeenCalled()
		expect(texts(renderer)).toContain('Pas de liaison')
	})
})
