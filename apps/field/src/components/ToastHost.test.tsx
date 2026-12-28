import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

const mockUseScreenReaderEnabled = jest.fn(() => false)
jest.mock('../hooks/useScreenReaderEnabled', () => ({
	useScreenReaderEnabled: () => mockUseScreenReaderEnabled(),
}))

import { EMPTY_TOAST_QUEUE, TOAST_DURATION_MS, enqueueToast } from '../lib/toast-queue'
import { ToastHost } from './ToastHost'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

beforeEach(() => {
	mockUseScreenReaderEnabled.mockReturnValue(false)
	jest.useFakeTimers()
})

afterEach(() => {
	jest.useRealTimers()
})

async function render(props: {
	queue: ReturnType<typeof enqueueToast>
	onDismiss?: () => void
	onAction?: (id: string) => void
	bottom?: number
	hidden?: boolean
}) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n },
				createElement(ToastHost, {
					queue: props.queue,
					onDismiss: props.onDismiss ?? jest.fn(),
					onAction: props.onAction ?? jest.fn(),
					bottom: props.bottom,
					hidden: props.hidden,
				}),
			),
		)
	})
	return renderer
}

// The app's one transient-message surface.
describe('ToastHost accessibility', () => {
	it('carries a polite live region on the outer host, the container that appears', async () => {
		const queue = enqueueToast(EMPTY_TOAST_QUEUE, {
			id: 'a',
			message: 'Point créé',
			tone: 'success',
		})
		const renderer = await render({ queue })

		expect(renderer.root.findByProps({ testID: 'toast-host' }).props.accessibilityLiveRegion).toBe(
			'polite',
		)

		await act(() => renderer.unmount())
	})

	it('gives the action button a role and a label matching its visible text', async () => {
		const queue = enqueueToast(EMPTY_TOAST_QUEUE, {
			id: 'a',
			message: 'Échec de création',
			tone: 'warning',
			action: { labelKey: 'field.toast.retry', actionId: 'retry:a' },
		})
		const renderer = await render({ queue })

		const action = renderer.root.findByProps({ testID: 'toast-action' })
		expect(action.props.accessibilityRole).toBe('button')
		const label = action.findByType(Text).props.children
		expect(action.props.accessibilityLabel).toBe(label)

		await act(() => renderer.unmount())
	})

	it('auto-dismisses an ordinary toast after its duration when no screen reader is active', async () => {
		const onDismiss = jest.fn()
		const queue = enqueueToast(EMPTY_TOAST_QUEUE, {
			id: 'a',
			message: 'Point créé',
			tone: 'success',
		})
		const renderer = await render({ queue, onDismiss })

		await act(() => {
			jest.advanceTimersByTime(TOAST_DURATION_MS)
		})
		expect(onDismiss).toHaveBeenCalledTimes(1)

		await act(() => renderer.unmount())
	})

	// A screen-reader user reading the toast at voice speed must not lose the
	// race against the timer; it stays up until replaced or dismissed by hand.
	it('never auto-dismisses a toast while a screen reader is active, action or not', async () => {
		mockUseScreenReaderEnabled.mockReturnValue(true)
		const onDismiss = jest.fn()
		const queue = enqueueToast(EMPTY_TOAST_QUEUE, {
			id: 'a',
			message: 'Point créé',
			tone: 'success',
		})
		const renderer = await render({ queue, onDismiss })

		await act(() => {
			jest.advanceTimersByTime(TOAST_DURATION_MS * 10)
		})
		expect(onDismiss).not.toHaveBeenCalled()

		await act(() => renderer.unmount())
	})

	it('fires onAction with the toast action id when the action button is pressed', async () => {
		const onAction = jest.fn()
		const queue = enqueueToast(EMPTY_TOAST_QUEUE, {
			id: 'a',
			message: 'Échec de création',
			tone: 'warning',
			action: { labelKey: 'field.toast.retry', actionId: 'retry:a' },
		})
		const renderer = await render({ queue, onAction })

		await act(() => {
			renderer.root.findByProps({ testID: 'toast-action' }).props.onPress()
		})
		expect(onAction).toHaveBeenCalledWith('retry:a')

		await act(() => renderer.unmount())
	})
})

// The map's "+" sat in the default slot, under the toast announcing the POI it created.
describe('ToastHost placement', () => {
	const queue = enqueueToast(EMPTY_TOAST_QUEUE, { id: 'a', message: 'Point créé', tone: 'success' })

	it('sits at the bottom offset the screen asks for', async () => {
		const renderer = await render({ queue, bottom: 120 })
		const style = renderer.root.findByProps({ testID: 'toast-host' }).props.style
		expect(Object.assign({}, ...[style].flat())).toMatchObject({ bottom: 120 })
		await act(() => renderer.unmount())
	})

	it('draws nothing while hidden, yet keeps counting down to its dismissal', async () => {
		const onDismiss = jest.fn()
		const renderer = await render({ queue, hidden: true, onDismiss })
		expect(renderer.root.findAllByProps({ testID: 'toast-host' })).toHaveLength(0)
		await act(() => jest.advanceTimersByTime(TOAST_DURATION_MS))
		expect(onDismiss).toHaveBeenCalledTimes(1)
		await act(() => renderer.unmount())
	})
})
