// Imported first so its MapLibre mock registers before MapScreen.LabelLayers loads the module.
import {
	GeoJSONSource,
	Layer,
	mockedStorage,
	readingFixture,
	renderMapScreen,
	renderMapScreenIn,
} from './MapScreen.test-harness'

import { MARKER_ICON_LAYER_ID } from '../lib/marker-feature'
import { ZONE_LABEL_LAYER_ID } from '../lib/zone-feature'
import { themeColors } from '../theme'
import { MARKER_LABEL_LAYER_ID } from './MapScreen.LabelLayers'

// A failed glyph fetch (no `text-font`, a style without `glyphs`,
// fonts out of reach offline) drops every layer of the source's tile, beyond
// the text: on "Plan IGN" icons and Zone fills vanished with their labels.
// So no source mixes text with anything else, and every text names a served font.
describe('MapScreen map labels', () => {
	it('keeps every text layer in a source of its own, with a served text-font', async () => {
		const { renderer } = await renderMapScreen(readingFixture())

		const iconLayer = renderer.root
			.findAllByType(Layer)
			.find((el) => el.props.id === MARKER_ICON_LAYER_ID)
		expect(iconLayer?.props.layout['text-field']).toBeUndefined()

		let textLayers = 0
		for (const source of renderer.root.findAllByType(GeoJSONSource)) {
			const layers = source.findAllByType(Layer)
			const hasText = layers.map((layer) => layer.props.layout?.['text-field'] !== undefined)
			if (!hasText.includes(true)) continue
			expect({ source: source.props.id, hasText }).toEqual({
				source: source.props.id,
				hasText: hasText.map(() => true),
			})
			for (const layer of layers) {
				expect(layer.props.layout['text-font']?.[0]).toMatch(/^Noto Sans /)
				textLayers++
			}
		}
		// Marker names, cluster counts, ranks in the Tournée, Zone names.
		expect(textLayers).toBe(4)
	})
})

// A name drawn on the map reads against the basemap shown, whatever the app theme.
describe('MapScreen map label colors', () => {
	async function labelPaints(styleId: string | null, wrapDark = false) {
		if (styleId) await mockedStorage.setItem('faufil-field-map-style', styleId)
		const { renderer } = wrapDark
			? await renderMapScreenIn('dark', readingFixture())
			: await renderMapScreen(readingFixture())
		const paint = (id: string) =>
			renderer.root.findAllByType(Layer).find((layer) => layer.props.id === id)?.props.paint
		return [paint(MARKER_LABEL_LAYER_ID), paint(ZONE_LABEL_LAYER_ID)].map((p) => ({
			text: p['text-color'],
			halo: p['text-halo-color'],
		}))
	}

	const DARK_TEXT = { text: themeColors.light.foreground, halo: themeColors.light.card }
	const LIGHT_TEXT = { text: themeColors.dark.foreground, halo: themeColors.dark.background }

	it.each(['dark', 'satellite', 'ign-ortho'])('draws light names on « %s »', async (styleId) => {
		expect(await labelPaints(styleId)).toEqual([LIGHT_TEXT, LIGHT_TEXT])
	})

	it.each(['positron', 'streets', 'topo'])('draws dark names on « %s »', async (styleId) => {
		expect(await labelPaints(styleId)).toEqual([DARK_TEXT, DARK_TEXT])
	})

	it('keeps dark names on « Sobre » in the dark theme', async () => {
		expect(await labelPaints('positron', true)).toEqual([DARK_TEXT, DARK_TEXT])
	})
})
