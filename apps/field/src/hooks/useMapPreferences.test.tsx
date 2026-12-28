import TestRenderer, { act } from 'react-test-renderer'

import { DEFAULT_STREETS_STYLE_URL } from '../lib/map-styles'
import { type ColorScheme, ThemeProvider } from '../theme'
import { useMapPreferences } from './useMapPreferences'

const mockStoredStyle = jest.fn<Promise<string | null>, []>()

jest.mock('../lib/map-preferences', () => ({
	loadStoredMapStyleId: () => mockStoredStyle(),
	loadStoredShowMoyenLabels: () => Promise.resolve(true),
	loadStoredShowPoiLabels: () => Promise.resolve(true),
	persistMapStyleId: jest.fn(() => Promise.resolve()),
	persistShowMoyenLabels: jest.fn(() => Promise.resolve()),
	persistShowPoiLabels: jest.fn(() => Promise.resolve()),
}))
jest.mock('../lib/route-notice-dismissal', () => ({
	loadRouteNoticeDismissed: () => Promise.resolve(false),
	dismissRouteNotice: jest.fn(() => Promise.resolve()),
}))
jest.mock('../lib/server-profile', () => ({
	useServerProfile: () => ({
		profile: { apiUrl: 'https://api.example', mapStyleUrl: mockMapStyleUrl },
	}),
}))
let mockMapStyleUrl = DEFAULT_STREETS_STYLE_URL

beforeEach(() => {
	mockMapStyleUrl = DEFAULT_STREETS_STYLE_URL
	mockStoredStyle.mockResolvedValue(null)
})

async function shownBasemap(scheme: ColorScheme) {
	let seen: string | undefined
	function Probe() {
		seen = useMapPreferences().mapStyleId
		return null
	}
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			<ThemeProvider scheme={scheme}>
				<Probe />
			</ThemeProvider>,
		)
	})
	act(() => renderer.unmount())
	return seen
}

describe('useMapPreferences basemap and theme', () => {
	it('without a basemap chosen by hand: « Nuit » in dark, « Sobre » in light', async () => {
		expect(await shownBasemap('dark')).toBe('dark')
		expect(await shownBasemap('light')).toBe('positron')
	})

	it('a basemap chosen by hand stays in both themes', async () => {
		mockStoredStyle.mockResolvedValue('satellite')
		expect(await shownBasemap('dark')).toBe('satellite')
		expect(await shownBasemap('light')).toBe('satellite')
	})

	it('an instance with its own style keeps « Rues » in both themes', async () => {
		mockMapStyleUrl = 'http://192.168.1.10:8080/styles/streets/style.json'
		expect(await shownBasemap('dark')).toBe('streets')
		expect(await shownBasemap('light')).toBe('streets')
	})
})
