import { createI18nInstance } from '@faufil/i18n'
import { I18nextProvider } from 'react-i18next'
import { Modal, Platform, Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

const mockUseSafeAreaInsets = jest.fn()
jest.mock('react-native-safe-area-context', () => ({
	useSafeAreaInsets: () => mockUseSafeAreaInsets(),
}))

import { BottomSheet } from './BottomSheet'

const i18n = createI18nInstance('fr')

// Same as BottomSheet.test.tsx: wait for i18n before the first render.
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

describe('BottomSheet on iOS', () => {
	// « Choisir une photo » closed the menu and the photo library never opened on
	// iPhone: `onDismissed` fired while the `Modal` was still on screen.
	it('on iOS, calls onDismissed only once its Modal has been asked to close and reported it', async () => {
		const originalOS = Platform.OS
		Platform.OS = 'ios'
		jest.useFakeTimers()
		let renderer!: TestRenderer.ReactTestRenderer
		const events: string[] = []
		const modalPrototype = Modal.prototype as unknown as {
			componentDidUpdate: (this: { props: { visible?: boolean } }) => void
		}
		const didUpdate = modalPrototype.componentDidUpdate
		const spy = jest.spyOn(modalPrototype, 'componentDidUpdate').mockImplementation(function (
			this: { props: { visible?: boolean } },
			...args: unknown[]
		) {
			if (this.props.visible === false) events.push('modal hidden')
			return (didUpdate as (...a: unknown[]) => void).apply(this, args)
		})
		const onDismissed = jest.fn(() => events.push('onDismissed'))
		const sheet = (visible: boolean) =>
			withI18n(
				<BottomSheet visible={visible} onClose={jest.fn()} onDismissed={onDismissed}>
					<Text>hello</Text>
				</BottomSheet>,
			)
		await act(() => {
			renderer = TestRenderer.create(sheet(true))
		})
		await act(() => {
			renderer.update(sheet(false))
		})
		// Past the exit animation, then past every fallback timer: one `act` each, so the
		// Modal renders hidden before anything else runs.
		await act(() => {
			jest.advanceTimersByTime(200)
		})
		await act(() => {
			jest.advanceTimersByTime(1000)
		})

		// The Jest Modal mock reports its dismissal when `visible` turns false, as iOS does once
		// UIKit has removed it: the Modal is hidden first, then onDismissed, once.
		expect(events).toEqual(['modal hidden', 'onDismissed'])
		expect(renderer.root.findAllByType(Modal)).toHaveLength(0)
		spy.mockRestore()

		await act(() => {
			renderer.unmount()
		})
		jest.useRealTimers()
		Platform.OS = originalOS
	})
})
