import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { ActivityIndicator, Text as RNText } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { palette, themeColors } from '../theme'
import { RefreshButton } from './RefreshButton'

const i18n = createI18nInstance('fr')
const colors = themeColors.light

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

async function render(isFetching: boolean, onPress: () => void = () => {}) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n },
				createElement(RefreshButton, { isFetching, onPress }),
			),
		)
	})
	return renderer
}

// -style WCAG relative luminance / contrast ratio, straight from the sRGB
// spec — see UnavailableBanner.test.tsx for the precedent this borrows.
function srgbToLinear(channel: number): number {
	const c = channel / 255
	return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function relativeLuminance(hex: string): number {
	const n = Number.parseInt(hex.replace('#', ''), 16)
	const r = srgbToLinear((n >> 16) & 0xff)
	const g = srgbToLinear((n >> 8) & 0xff)
	const b = srgbToLinear(n & 0xff)
	return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrastRatio(a: string, b: string): number {
	const la = relativeLuminance(a)
	const lb = relativeLuminance(b)
	const [hi, lo] = la >= lb ? [la, lb] : [lb, la]
	return (hi + 0.05) / (lo + 0.05)
}

describe('RefreshButton', () => {
	it('renders the retry label and fires onPress when idle', async () => {
		const onPress = jest.fn()
		const renderer = await render(false, onPress)

		const texts = renderer.root.findAllByType(RNText).map((node) => node.props.children)
		expect(texts).toContain(i18n.t('field.refresh'))

		await act(() => {
			renderer.root.findByProps({ onPress }).props.onPress()
		})
		expect(onPress).toHaveBeenCalledTimes(1)

		await act(() => renderer.unmount())
	})

	it('shows a spinner instead of the label and disables itself while fetching', async () => {
		const renderer = await render(true)

		expect(renderer.root.findAllByType(RNText)).toHaveLength(0)
		expect(renderer.root.findByType(ActivityIndicator).props.color).toBe(colors.primaryForeground)
		expect(renderer.root.findByProps({ disabled: true })).toBeTruthy()

		await act(() => renderer.unmount())
	})

	// The old `#22aa66`/`#aaa` pair sat at 3.00:1 and 2.32:1, under the AA floor —
	// this guards the normal and the disabled background against a token tweak.
	it('renders normal and disabled backgrounds that clear WCAG AA (4.5:1) against the label/spinner color', () => {
		expect(contrastRatio(colors.primary, colors.primaryForeground)).toBeGreaterThanOrEqual(4.5)
		expect(contrastRatio(palette.primary[600], colors.primaryForeground)).toBeGreaterThanOrEqual(
			4.5,
		)
	})
})
