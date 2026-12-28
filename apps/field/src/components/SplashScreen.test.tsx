import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ActivityIndicator, Image, Text as RNText } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { themeColors } from '../theme'
import { LAUNCH_LOGO_SIZE, SplashScreen } from './SplashScreen'

// The SplashScreen renders at App.tsx's hydration barrier, BEFORE any provider is
// mounted, so these tests render it with NO wrapper: a throw means it reached for one.
async function renderSplash() {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(<SplashScreen />)
	})
	return renderer
}
const ios = join(__dirname, '../../ios/NavisField')

describe('SplashScreen', () => {
	it('renders with no providers mounted (context-free)', async () => {
		await expect(renderSplash()).resolves.toBeDefined()
	})

	it('shows the logo as one image named "Faufil Terrain", with no text to wait a font for', async () => {
		const renderer = await renderSplash()
		const logo = renderer.root.findByType(Image)
		expect(logo.props.accessibilityLabel).toBe('Faufil Terrain')
		expect(renderer.root.findAllByType(RNText)).toHaveLength(0)
	})

	it('shows a spinner tinted with the brand primary colour', async () => {
		const renderer = await renderSplash()
		const spinner = renderer.root.findByType(ActivityIndicator)
		expect(spinner.props.color).toBe(themeColors.light.primary)
	})

	// The native → JS handover must change nothing, so the file and size match.
	it('uses the very image of the iOS launch screen, at the size the storyboard gives it', () => {
		for (const suffix of ['', '@2x', '@3x']) {
			const js = readFileSync(join(__dirname, `../assets/brand/launch-logo${suffix}.png`))
			const native = readFileSync(
				join(ios, `Images.xcassets/LaunchLogo.imageset/LaunchLogo${suffix}.png`),
			)
			expect(js.equals(native)).toBe(true)
		}
		const storyboard = readFileSync(join(ios, 'LaunchScreen.storyboard'), 'utf8')
		expect(storyboard).toContain(`firstAttribute="width" constant="${LAUNCH_LOGO_SIZE.width}"`)
		expect(storyboard).toContain(`firstAttribute="height" constant="${LAUNCH_LOGO_SIZE.height}"`)
		expect(storyboard).not.toContain('<label')
	})
})
