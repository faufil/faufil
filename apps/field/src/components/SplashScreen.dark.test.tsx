import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Image, StyleSheet, View } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { themeColors } from '../theme'
import { SplashScreen } from './SplashScreen'

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
	__esModule: true,
	default: jest.fn(() => 'light'),
}))
const mockedUseColorScheme = jest.requireMock('react-native/Libraries/Utilities/useColorScheme')
	.default as jest.Mock

const ios = join(__dirname, '../../ios/NavisField/Images.xcassets')

async function rendered() {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(<SplashScreen />)
	})
	const view = renderer.root.findAllByType(View)[0]
	const image = renderer.root.findByType(Image).props.source
	return { color: StyleSheet.flatten(view.props.style).backgroundColor, image }
}

// The native launch screens follow the phone, so this one does too.
describe('SplashScreen on a phone in dark mode', () => {
	it('draws the dark card and the on-dark logo', async () => {
		mockedUseColorScheme.mockReturnValue('light')
		const light = await rendered()
		mockedUseColorScheme.mockReturnValue('dark')
		const dark = await rendered()
		expect(light.color).toBe(themeColors.light.card)
		expect(dark.color).toBe(themeColors.dark.card)
		expect(dark.image).not.toEqual(light.image)
	})

	it('uses the very dark image of the iOS launch screen', () => {
		for (const suffix of ['', '@2x', '@3x']) {
			const js = readFileSync(join(__dirname, `../assets/brand/launch-logo-dark${suffix}.png`))
			const native = readFileSync(join(ios, `LaunchLogo.imageset/LaunchLogoDark${suffix}.png`))
			expect(js.equals(native)).toBe(true)
		}
	})

	// Native files can't read the tokens: this keeps their dark splash on the dark card.
	it('gives the native dark launch screens the dark card colour', () => {
		const [, r, g, b] = themeColors.dark.card.toUpperCase().match(/#(..)(..)(..)/) ?? []
		const colorset = JSON.parse(
			readFileSync(join(ios, 'LaunchBackground.colorset/Contents.json'), 'utf8'),
		)
		const dark = colorset.colors.find((entry: { appearances?: unknown }) => entry.appearances)
		expect(dark.color.components).toMatchObject({ red: `0x${r}`, green: `0x${g}`, blue: `0x${b}` })
		const android = readFileSync(
			join(__dirname, '../../android/app/src/main/res/values-night/colors.xml'),
			'utf8',
		)
		expect(android).toContain(`<color name="splash_background">#${r}${g}${b}</color>`)
	})
})
