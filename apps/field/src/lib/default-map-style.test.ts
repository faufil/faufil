import { defaultMapStyleId, hasInstanceStyle } from './default-map-style'
import { DEFAULT_STREETS_STYLE_URL } from './map-styles'

const BOX_STYLE_URL = 'http://192.168.1.10:8080/styles/streets/style.json'

// See default-map-style.ts's own comment.
describe('defaultMapStyleId', () => {
	it('is positron ("Sobre") on a profile using the public style', () => {
		expect(hasInstanceStyle(DEFAULT_STREETS_STYLE_URL)).toBe(false)
		expect(defaultMapStyleId(DEFAULT_STREETS_STYLE_URL, 'light')).toBe('positron')
	})

	it('is streets ("Rues") on a profile that serves its own style', () => {
		expect(hasInstanceStyle(BOX_STYLE_URL)).toBe(true)
		expect(defaultMapStyleId(BOX_STYLE_URL, 'dark')).toBe('streets')
	})
})
