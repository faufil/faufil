import { Appearance, StatusBar } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { type ThemePreference, persistThemePreference } from '../lib/theme-preference'
import { AppearanceProvider, useThemePreference } from './AppearanceProvider'
import { type ColorScheme, useTheme } from './index'

jest.mock('../lib/theme-preference', () => ({
	...jest.requireActual('../lib/theme-preference'),
	persistThemePreference: jest.fn(() => Promise.resolve()),
}))

// RN's own subscription to the phone's scheme; only its answer matters here.
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
	__esModule: true,
	default: jest.fn(() => 'light'),
}))
const mockedUseColorScheme = jest.requireMock('react-native/Libraries/Utilities/useColorScheme')
	.default as jest.Mock

beforeEach(() => {
	mockedUseColorScheme.mockReturnValue('light')
	jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {})
	jest.spyOn(StatusBar, 'setBarStyle').mockImplementation(() => {})
})

afterEach(() => jest.restoreAllMocks())

const seen: {
	scheme?: ColorScheme
	setPreference?: (preference: ThemePreference) => void
} = {}

function Probe() {
	seen.scheme = useTheme().scheme
	seen.setPreference = useThemePreference().setPreference
	return null
}

function tree(initialPreference: ThemePreference) {
	return (
		<AppearanceProvider initialPreference={initialPreference}>
			<Probe />
		</AppearanceProvider>
	)
}

function render(initialPreference: ThemePreference) {
	let renderer!: TestRenderer.ReactTestRenderer
	act(() => {
		renderer = TestRenderer.create(tree(initialPreference))
	})
	return renderer
}

describe('AppearanceProvider', () => {
	it('« Système » follows a change on the phone without a restart', () => {
		const renderer = render('system')
		expect(seen.scheme).toBe('light')
		mockedUseColorScheme.mockReturnValue('dark')
		act(() => renderer.update(tree('system')))
		expect(seen.scheme).toBe('dark')
		expect(StatusBar.setBarStyle).toHaveBeenLastCalledWith('light-content')
		act(() => renderer.unmount())
	})

	it('« Sombre » holds against a light phone', () => {
		const renderer = render('dark')
		expect(seen.scheme).toBe('dark')
		act(() => renderer.unmount())
	})

	it('a choice applies to native components and is stored', () => {
		const renderer = render('system')
		act(() => seen.setPreference?.('dark'))
		expect(seen.scheme).toBe('dark')
		expect(Appearance.setColorScheme).toHaveBeenLastCalledWith('dark')
		expect(persistThemePreference).toHaveBeenLastCalledWith('dark')
		act(() => seen.setPreference?.('system'))
		expect(Appearance.setColorScheme).toHaveBeenLastCalledWith('unspecified')
		expect(seen.scheme).toBe('light')
		expect(StatusBar.setBarStyle).toHaveBeenLastCalledWith('dark-content')
		act(() => renderer.unmount())
	})
})
