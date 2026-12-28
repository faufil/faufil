import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import TestRenderer, { act } from 'react-test-renderer'

import { LiaisonBanner } from './LiaisonBanner'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

async function render(downForMs: number | null = null) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n },
				createElement(LiaisonBanner, { downForMs, onPress: jest.fn(), topInset: 0 }),
			),
		)
	})
	return renderer
}

// The cross-app Liaison indicator.
describe('LiaisonBanner', () => {
	it('renders as an alert, announced via a polite live region', async () => {
		const renderer = await render()

		const banner = renderer.root.findByProps({ testID: 'liaison-banner' })
		expect(banner.props.accessibilityRole).toBe('alert')
		// A lost Liaison is a standing warning, not the one surface
		// (UnavailableBanner) that cuts an ongoing action — stays `polite`.
		expect(banner.props.accessibilityLiveRegion).toBe('polite')

		await act(() => renderer.unmount())
	})

	it('tapping the banner invokes onPress', async () => {
		const onPress = jest.fn()
		let renderer!: TestRenderer.ReactTestRenderer
		await act(() => {
			renderer = TestRenderer.create(
				createElement(
					I18nextProvider,
					{ i18n },
					createElement(LiaisonBanner, { downForMs: null, onPress, topInset: 0 }),
				),
			)
		})

		await act(() => renderer.root.findByProps({ testID: 'liaison-banner' }).props.onPress())
		expect(onPress).toHaveBeenCalledTimes(1)

		await act(() => renderer.unmount())
	})
})
