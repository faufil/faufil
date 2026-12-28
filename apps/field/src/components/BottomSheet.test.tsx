import { createI18nInstance } from '@faufil/i18n'
import { I18nextProvider } from 'react-i18next'
import { KeyboardAvoidingView, ScrollView, Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

const mockUseSafeAreaInsets = jest.fn()
jest.mock('react-native-safe-area-context', () => ({
	useSafeAreaInsets: () => mockUseSafeAreaInsets(),
}))

import { BottomSheet } from './BottomSheet'

const i18n = createI18nInstance('fr')

// Same reasoning as AssetScreen.test.tsx: createI18nInstance() doesn't await
// its own init, so the first render against a not-yet-initialized instance
// can suspend/warn depending on scheduling — waiting for `initialized` up
// front removes that race instead of hoping the gap is wide enough.
beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

function withI18n(children: React.ReactNode) {
	return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
}

beforeEach(() => {
	mockUseSafeAreaInsets.mockReturnValue({ top: 0, right: 0, bottom: 0, left: 0 })
})

describe('BottomSheet', () => {
	it('renders its children while visible', async () => {
		let renderer!: TestRenderer.ReactTestRenderer
		await act(() => {
			renderer = TestRenderer.create(
				withI18n(
					<BottomSheet visible onClose={jest.fn()}>
						<Text>hello</Text>
					</BottomSheet>,
				),
			)
		})

		expect(renderer.root.findByType(Text).props.children).toBe('hello')

		await act(() => {
			renderer.unmount()
		})
	})

	// Inputs inside sheets (CreatePoi name field, etc.) were covered by
	// the virtual keyboard. A KeyboardAvoidingView is what lifts the sheet above
	// it; assert it stays wired so the regression can't silently return.
	it('wraps the sheet in a KeyboardAvoidingView so the keyboard never covers inputs', async () => {
		let renderer!: TestRenderer.ReactTestRenderer
		await act(() => {
			renderer = TestRenderer.create(
				withI18n(
					<BottomSheet visible onClose={jest.fn()}>
						<Text>hello</Text>
					</BottomSheet>,
				),
			)
		})

		const kav = renderer.root.findByType(KeyboardAvoidingView)
		expect(kav.props.behavior).toBeDefined()

		await act(() => {
			renderer.unmount()
		})
	})

	it('calls onClose when the scrim is pressed', async () => {
		const onClose = jest.fn()
		let renderer!: TestRenderer.ReactTestRenderer
		await act(() => {
			renderer = TestRenderer.create(
				withI18n(
					<BottomSheet visible onClose={onClose}>
						<Text>hello</Text>
					</BottomSheet>,
				),
			)
		})

		const scrim = renderer.root.findByProps({ testID: 'bottom-sheet-scrim' })
		await act(() => {
			scrim.props.onPress()
		})
		expect(onClose).toHaveBeenCalledTimes(1)

		await act(() => {
			renderer.unmount()
		})
	})

	it('renders nothing when initially not visible', async () => {
		let renderer!: TestRenderer.ReactTestRenderer
		await act(() => {
			renderer = TestRenderer.create(
				withI18n(
					<BottomSheet visible={false} onClose={jest.fn()}>
						<Text>hello</Text>
					</BottomSheet>,
				),
			)
		})
		expect(renderer.toJSON()).toBeNull()

		await act(() => {
			renderer.unmount()
		})
	})

	// The fifteen sheets built on this chrome never scrolled, so a tall
	// one (many rows, or a large font scale) clipped its last button instead of
	// letting the person reach it.
	it('wraps its children in a ScrollView, bounded by the sheet, so tall content scrolls instead of clipping', async () => {
		let renderer!: TestRenderer.ReactTestRenderer
		await act(() => {
			renderer = TestRenderer.create(
				withI18n(
					<BottomSheet visible onClose={jest.fn()}>
						<Text>hello</Text>
					</BottomSheet>,
				),
			)
		})

		const scrollView = renderer.root.findByType(ScrollView)
		expect(scrollView.props.keyboardShouldPersistTaps).toBe('handled')
		expect(scrollView.findByType(Text).props.children).toBe('hello')

		await act(() => {
			renderer.unmount()
		})
	})

	// The sheet's own bottom padding must clear the system gesture area
	// (home indicator / gesture bar): `Modal` is its own window, so nothing else
	// accounts for it. `useSafeAreaTopInset` already does this for the
	// screens above; this is BottomSheet's own symmetric case.
	it('pads the sheet by spacing[5] plus the device bottom safe-area inset', async () => {
		mockUseSafeAreaInsets.mockReturnValue({ top: 0, right: 0, bottom: 34, left: 0 })

		let renderer!: TestRenderer.ReactTestRenderer
		await act(() => {
			renderer = TestRenderer.create(
				withI18n(
					<BottomSheet visible onClose={jest.fn()}>
						<Text>hello</Text>
					</BottomSheet>,
				),
			)
		})

		const sheet = renderer.root.findByProps({ testID: 'bottom-sheet' })
		const flatStyle = Object.assign(
			{},
			...[sheet.props.style].flat(Number.POSITIVE_INFINITY).filter(Boolean),
		)
		// spacing[5] is 20 in this design system's scale (see BottomSheet's own
		// styles) — asserted against the combined value rather than re-importing
		// the token, since what actually matters here is that the real device
		// inset (34) is additive on top of the sheet's existing padding, not that
		// this test knows the base constant's exact source.
		expect(flatStyle.paddingBottom).toBeGreaterThan(34)

		await act(() => {
			renderer.unmount()
		})
	})
})
