import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { StyleSheet } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { MAP_CONTROL_GAP_PX, MAP_EDGE_PX } from '../lib/map-chrome-layout'
import { MAP_CONTROL_SIZE_PX } from '../lib/map-layout'
// The harness first: its tRPC mock must be in place before MapSearchBar loads.
import {
	MapSearchFab,
	controller,
	i18n,
	pont,
	renderSearch,
	texts,
} from './MapSearchBar.test-harness'

// The open search on screen (planches 16 and 18): where it sits, what it lists
// before any text, the place sheet, closing. The ranking and states themselves are covered by
// lib/map-search-view.test.ts; the geocoder side by MapSearchBar.places.test.tsx.

describe('MapSearchBar', () => {
	it('draws nothing while closed; the magnifier sits one slot under « Affichage »', async () => {
		const renderer = await renderSearch(controller({ open: false }))
		expect(renderer.toJSON()).toBeNull()

		let fab!: TestRenderer.ReactTestRenderer
		await act(() => {
			fab = TestRenderer.create(
				createElement(
					I18nextProvider,
					{ i18n },
					createElement(MapSearchFab, { controlsTop: 100, onOpen: jest.fn() }),
				),
			)
		})
		expect(
			StyleSheet.flatten(fab.root.findByProps({ testID: 'map-search-fab' }).props.style),
		).toMatchObject({ top: 100 + MAP_CONTROL_SIZE_PX + MAP_CONTROL_GAP_PX })
		await act(() => fab.unmount())
	})

	it('opens the field in place of the name, short of the SOS', async () => {
		const renderer = await renderSearch(controller())

		const style = StyleSheet.flatten(
			renderer.root.findByProps({ testID: 'map-search-container' }).props.style,
		)
		expect(style).toMatchObject({ top: 46, left: MAP_EDGE_PX, right: 100 })
	})

	it('before typing, lists the nearest Moyens and POI with their distance', async () => {
		const renderer = await renderSearch(controller())

		const shown = texts(renderer)
		expect(shown).toContain('Les plus proches')
		expect(shown.indexOf('Équipe Rhône')).toBeLessThan(shown.indexOf('Poste de secours'))
		expect(shown).toContain('334 m')
	})

	it('without a position, lists them by name, with no distance', async () => {
		const renderer = await renderSearch(controller({ from: undefined }))

		const shown = texts(renderer)
		expect(shown.indexOf('Équipe Rhône')).toBeLessThan(shown.indexOf('Poste de secours'))
		expect(shown.some((text) => typeof text === 'string' && / (k)?m$/.test(text))).toBe(false)
	})

	it('the place sheet offers « Ajouter un POI ici » only with the right to create one', async () => {
		const allowed = controller({ chosenPlace: pont })
		let renderer = await renderSearch(allowed)
		expect(texts(renderer)).toEqual(expect.arrayContaining(['Pont Lafayette', '1,1 km', 'Lyon']))
		await act(() =>
			renderer.root.findByProps({ testID: 'map-search-add-poi-here' }).props.onPress(),
		)
		expect(allowed.onAddPoiHere).toHaveBeenCalledWith(pont.item)
		await act(() => renderer.unmount())

		renderer = await renderSearch(controller({ chosenPlace: pont, canCreatePoi: false }))
		expect(renderer.root.findAllByProps({ testID: 'map-search-add-poi-here' })).toHaveLength(0)
	})

	it('closes from the back button and from a tap off the search', async () => {
		const search = controller()
		const renderer = await renderSearch(search)

		await act(() => renderer.root.findByProps({ testID: 'map-search-collapse' }).props.onPress())
		await act(() => renderer.root.findByProps({ testID: 'map-search-backdrop' }).props.onPress())

		expect(search.onClose).toHaveBeenCalledTimes(2)
	})
})
