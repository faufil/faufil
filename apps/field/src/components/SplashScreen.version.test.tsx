import { contrastRatio } from '@faufil/design-tokens'
import { NativeModules, StyleSheet, Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { themeColors } from '../theme'
import { SplashScreen } from './SplashScreen'
import { SPLASH_VERSION_COLOR } from './SplashVersion'

// The version, discreet, at the bottom of the splash. Rendered with NO
// provider around it: SplashScreen mounts before any.
async function renderSplash() {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(<SplashScreen />)
	})
	return renderer
}

const nativeModules = NativeModules as { RNDeviceInfo?: unknown }

describe('SplashScreen version', () => {
	const original = nativeModules.RNDeviceInfo
	afterEach(() => {
		nativeModules.RNDeviceInfo = original
	})

	it('shows the version and build, without a label, with no provider mounted', async () => {
		nativeModules.RNDeviceInfo = { appVersion: '1.60.0', buildNumber: '1700' }
		const renderer = await renderSplash()
		const texts = renderer.root.findAllByType(Text)
		expect(texts).toHaveLength(1)
		expect(texts[0].props.children).toBe('1.60.0 (1700)')
		const style = StyleSheet.flatten(texts[0].props.style)
		expect(style.position).toBe('absolute')
		// The only text on the splash, in the system font: nothing waits for the app's fonts.
		expect(style.fontFamily).toBeUndefined()
	})

	it('shows nothing when the version is unknown', async () => {
		nativeModules.RNDeviceInfo = null
		const renderer = await renderSplash()
		expect(renderer.root.findAllByType(Text)).toHaveLength(0)
	})

	it.each(['light', 'dark'] as const)('reads at 4.5:1 on the %s card', (scheme) => {
		const colors = themeColors[scheme]
		expect(contrastRatio(colors[SPLASH_VERSION_COLOR], colors.card)).toBeGreaterThanOrEqual(4.5)
	})
})
