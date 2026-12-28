import { act } from 'react-test-renderer'

import {
	answer,
	controller,
	equipe,
	mockGeocodeCalls,
	renderSearch,
	settleDebounce,
	texts,
	type,
} from './MapSearchBar.test-harness'

// The search while typing (planches 17 and 19): Moyens and POI at once, places once the
// geocoder answers this very text, and what shows offline or when nothing matches.

describe('MapSearchBar, while typing', () => {
	it('while typing, shows the Moyens and POI at once, then the places', async () => {
		const renderer = await renderSearch(controller())

		await type(renderer, 'po')
		expect(texts(renderer)).toEqual(
			expect.arrayContaining(['Moyens et POI', 'Poste de secours', 'Lieux', 'Recherche…']),
		)

		await settleDebounce()
		await answer('po', [{ label: 'Pont Lafayette', context: 'Lyon', lat: 45.76, lon: 4.85 }])
		expect(texts(renderer)).toEqual(expect.arrayContaining(['Pont Lafayette', 'Lyon']))
		expect(texts(renderer)).not.toContain('Recherche…')
	})

	it('a slow answer to an older text never replaces the newer one', async () => {
		const renderer = await renderSearch(controller())

		await type(renderer, 'pont')
		await settleDebounce()
		await type(renderer, 'pont m')
		await settleDebounce()
		await answer('pont m', [{ label: 'Pont Morand', lat: 45.77, lon: 4.85 }])
		await answer('pont', [{ label: 'Pont Lafayette', lat: 45.76, lon: 4.85 }])

		expect(texts(renderer)).toContain('Pont Morand')
		expect(texts(renderer)).not.toContain('Pont Lafayette')
	})

	it('offline, Moyens and POI stay searchable and the places say why they are empty', async () => {
		const renderer = await renderSearch(controller({ offline: true }))

		await type(renderer, 'po')
		await settleDebounce()

		expect(texts(renderer)).toEqual(
			expect.arrayContaining(['Poste de secours', 'Hors réseau : lieux indisponibles']),
		)
		expect(mockGeocodeCalls).toEqual([])
	})

	it('says « Aucun résultat » once nothing matches anywhere', async () => {
		const renderer = await renderSearch(controller())

		await type(renderer, 'zz')
		await settleDebounce()
		await answer('zz', [])

		expect(texts(renderer)).toContain('Aucun résultat')
	})

	it('a Moyen or a POI goes to its sheet; a place gets its own', async () => {
		const search = controller()
		const renderer = await renderSearch(search)

		await act(() =>
			renderer.root.findByProps({ testID: 'map-search-moyen-asset-1' }).props.onPress(),
		)
		expect(search.onSelectEntity).toHaveBeenCalledWith(equipe)

		await type(renderer, 'pont')
		await settleDebounce()
		await answer('pont', [{ label: 'Pont Lafayette', context: 'Lyon', lat: 45.76, lon: 4.85 }])
		await act(() => renderer.root.findByProps({ testID: 'map-search-place' }).props.onPress())
		expect(search.onChoosePlace).toHaveBeenCalledWith(
			expect.objectContaining({ item: expect.objectContaining({ name: 'Pont Lafayette' }) }),
		)
	})
})
