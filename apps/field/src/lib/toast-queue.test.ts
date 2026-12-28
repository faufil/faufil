import {
	EMPTY_TOAST_QUEUE,
	TOAST_DURATION_MS,
	type Toast,
	advanceToastQueue,
	dismissToast,
	enqueueToast,
	toastDurationMs,
} from './toast-queue'

const success = (id: string, message = id): Toast => ({ id, message, tone: 'success' })
const withAction = (id: string): Toast => ({
	id,
	message: id,
	tone: 'warning',
	action: { labelKey: 'field.toast.retry', actionId: `retry:${id}` },
})

// App Terrain had two hand-rolled pills and no notion of a second message being
// due. What overlapping used to produce is exactly what these tests forbid.
describe('enqueueToast', () => {
	it('shows the first message immediately', () => {
		expect(enqueueToast(EMPTY_TOAST_QUEUE, success('a')).current?.id).toBe('a')
	})

	it('queues the next behind it instead of replacing it', () => {
		const state = enqueueToast(enqueueToast(EMPTY_TOAST_QUEUE, success('a')), success('b'))

		expect(state.current?.id).toBe('a')
		expect(state.pending.map((toast) => toast.id)).toEqual(['b'])
	})
})

describe('advanceToastQueue', () => {
	// The "s'enchaînent sans se recouvrir" criterion: two POIs created back to back give
	// two toasts, one after the other.
	it('promotes the queued message when the current one ends', () => {
		let state = enqueueToast(EMPTY_TOAST_QUEUE, success('a'))
		state = enqueueToast(state, success('b'))
		state = advanceToastQueue(state)

		expect(state.current?.id).toBe('b')
		expect(state.pending).toEqual([])
	})

	it('goes back to showing nothing when the queue is empty', () => {
		const state = advanceToastQueue(enqueueToast(EMPTY_TOAST_QUEUE, success('a')))

		expect(state.current).toBeNull()
	})

	it('is harmless on an already-empty queue', () => {
		expect(advanceToastQueue(EMPTY_TOAST_QUEUE)).toEqual(EMPTY_TOAST_QUEUE)
	})
})

describe('toastDurationMs', () => {
	it('auto-dismisses an ordinary confirmation', () => {
		expect(toastDurationMs(success('a'))).toBe(TOAST_DURATION_MS)
	})

	// « Réessayer » is the entire recovery path after a failed creation. Giving the user
	// 2.4s to notice, read and reach it would make the offer a trap.
	it('never auto-dismisses a message that offers an action', () => {
		expect(toastDurationMs(withAction('a'))).toBeNull()
	})

	// A screen-reader user reading a 4s-or-shorter toast at voice speed loses the
	// race against the timer. An active screen reader makes every toast behave like an
	// action toast: it stays until replaced or dismissed by hand, action or not.
	it('never auto-dismisses any toast while a screen reader is active', () => {
		expect(toastDurationMs(success('a'), true)).toBeNull()
	})

	it('keeps auto-dismissing an ordinary confirmation when no screen reader is active', () => {
		expect(toastDurationMs(success('a'), false)).toBe(TOAST_DURATION_MS)
	})
})

describe('dismissToast', () => {
	it('advances the queue when the dismissed toast is the visible one', () => {
		let state = enqueueToast(EMPTY_TOAST_QUEUE, withAction('a'))
		state = enqueueToast(state, success('b'))

		expect(dismissToast(state, 'a').current?.id).toBe('b')
	})

	// A retry that succeeds makes its own failure warning false; it has to go even if it
	// never got to the front.
	it('removes a queued toast without disturbing the visible one', () => {
		let state = enqueueToast(EMPTY_TOAST_QUEUE, success('a'))
		state = enqueueToast(state, withAction('b'))
		state = dismissToast(state, 'b')

		expect(state.current?.id).toBe('a')
		expect(state.pending).toEqual([])
	})

	it('ignores an id that is not queued at all', () => {
		const state = enqueueToast(EMPTY_TOAST_QUEUE, success('a'))

		expect(dismissToast(state, 'nope')).toEqual(state)
	})
})
