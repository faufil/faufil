import { StatusBar } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { StatusBarStyleProvider, useLightStatusBar } from './light-status-bar'
import type { ColorScheme } from './tokens'

beforeEach(() => jest.spyOn(StatusBar, 'setBarStyle').mockImplementation(() => {}))
afterEach(() => jest.restoreAllMocks())

function DarkScreen() {
	useLightStatusBar()
	return null
}

const tree = (scheme: ColorScheme, screens: number) => (
	<StatusBarStyleProvider scheme={scheme}>
		{screens > 0 && <DarkScreen />}
		{screens > 1 && <DarkScreen />}
	</StatusBarStyleProvider>
)

function render(scheme: ColorScheme, screens: number) {
	let renderer!: TestRenderer.ReactTestRenderer
	act(() => {
		renderer = TestRenderer.create(tree(scheme, screens))
	})
	return renderer
}

describe('status bar icons', () => {
	it('follow the theme', () => {
		const renderer = render('light', 0)
		expect(StatusBar.setBarStyle).toHaveBeenLastCalledWith('dark-content')
		act(() => renderer.update(tree('dark', 0)))
		expect(StatusBar.setBarStyle).toHaveBeenLastCalledWith('light-content')
		act(() => renderer.unmount())
	})

	it('turn light while a dark screen shows, then back to the light theme', () => {
		const renderer = render('light', 0)
		act(() => renderer.update(tree('light', 1)))
		expect(StatusBar.setBarStyle).toHaveBeenLastCalledWith('light-content')
		act(() => renderer.update(tree('light', 0)))
		expect(StatusBar.setBarStyle).toHaveBeenLastCalledWith('dark-content')
		act(() => renderer.unmount())
	})

	it('stay light until the last dark screen closes', () => {
		const renderer = render('light', 2)
		act(() => renderer.update(tree('light', 1)))
		expect(StatusBar.setBarStyle).toHaveBeenLastCalledWith('light-content')
		act(() => renderer.update(tree('light', 0)))
		expect(StatusBar.setBarStyle).toHaveBeenLastCalledWith('dark-content')
		act(() => renderer.unmount())
	})

	it('stay light in dark theme once the dark screen closes', () => {
		const renderer = render('dark', 1)
		act(() => renderer.update(tree('dark', 0)))
		expect(StatusBar.setBarStyle).toHaveBeenLastCalledWith('light-content')
		act(() => renderer.unmount())
	})

	it('stay light when the theme turns light under a dark screen', () => {
		const renderer = render('dark', 1)
		act(() => renderer.update(tree('light', 1)))
		expect(StatusBar.setBarStyle).toHaveBeenLastCalledWith('light-content')
		act(() => renderer.unmount())
	})
})
