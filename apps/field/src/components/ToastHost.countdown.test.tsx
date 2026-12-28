import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import TestRenderer, { act } from 'react-test-renderer'

jest.mock('../hooks/useScreenReaderEnabled', () => ({
	useScreenReaderEnabled: () => false,
}))

import { EMPTY_TOAST_QUEUE, TOAST_DURATION_MS, enqueueToast } from '../lib/toast-queue'
import { ToastHost } from './ToastHost'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

beforeEach(() => {
	jest.useFakeTimers()
})

afterEach(() => {
	jest.useRealTimers()
})

// MapScreen and AssetScreen pass a fresh `onDismiss` on every render. A map
// receiving positions re-renders more often than the toast lasts, and each new function
// restarted the countdown: the toast stayed over the map for minutes.
describe('ToastHost countdown across re-renders', () => {
	function element(queue: ReturnType<typeof enqueueToast>, onDismiss: () => void) {
		return createElement(
			I18nextProvider,
			{ i18n },
			createElement(ToastHost, { queue, onDismiss, onAction: jest.fn() }),
		)
	}

	it('dismisses after its duration even with a new onDismiss on each render, one render per second', async () => {
		const calls = jest.fn()
		const queue = enqueueToast(EMPTY_TOAST_QUEUE, {
			id: 'a',
			message: 'Point ajouté',
			tone: 'success',
		})
		let renderer!: TestRenderer.ReactTestRenderer
		await act(() => {
			renderer = TestRenderer.create(element(queue, () => calls()))
		})

		for (let elapsed = 0; elapsed < TOAST_DURATION_MS; elapsed += 1000) {
			await act(() => jest.advanceTimersByTime(Math.min(1000, TOAST_DURATION_MS - elapsed)))
			await act(() => renderer.update(element(queue, () => calls())))
		}
		expect(calls).toHaveBeenCalledTimes(1)

		await act(() => renderer.unmount())
	})

	it('keeps a toast with an action on screen, re-renders or not', async () => {
		const calls = jest.fn()
		const queue = enqueueToast(EMPTY_TOAST_QUEUE, {
			id: 'a',
			message: 'Échec de création',
			tone: 'warning',
			action: { labelKey: 'field.toast.retry', actionId: 'retry:a' },
		})
		let renderer!: TestRenderer.ReactTestRenderer
		await act(() => {
			renderer = TestRenderer.create(element(queue, () => calls()))
		})
		for (let i = 0; i < 10; i++) {
			await act(() => jest.advanceTimersByTime(1000))
			await act(() => renderer.update(element(queue, () => calls())))
		}
		expect(calls).not.toHaveBeenCalled()
		expect(renderer.root.findAllByProps({ testID: 'toast-host' }).length).toBeGreaterThan(0)

		await act(() => renderer.unmount())
	})
})
