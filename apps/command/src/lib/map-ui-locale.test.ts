import { createI18nInstance } from '@faufil/i18n'
import { beforeAll, describe, expect, it } from 'vitest'

import { mapUiLocale } from './map-ui-locale'

const fr = createI18nInstance('fr')
const en = createI18nInstance('en')

beforeAll(async () => {
	for (const i18n of [fr, en]) {
		if (!i18n.isInitialized) {
			await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
		}
	}
})

describe('mapUiLocale', () => {
	it('names the map and its markers in French', () => {
		const locale = mapUiLocale((key) => fr.t(key))
		expect(locale['Map.Title']).toBe('Carte')
		expect(locale['Marker.Title']).toBe('Repère')
		expect(locale['NavigationControl.ZoomIn']).toBe('Zoomer')
	})

	it('names the map and its markers in English', () => {
		const locale = mapUiLocale((key) => en.t(key))
		expect(locale['Map.Title']).toBe('Map')
		expect(locale['Marker.Title']).toBe('Marker')
	})

	it('has a text for every id it passes to MapLibre', () => {
		for (const i18n of [fr, en]) {
			for (const [id, text] of Object.entries(mapUiLocale((key) => i18n.t(key)))) {
				expect(text, id).not.toMatch(/^mapControls\./)
			}
		}
	})
})
