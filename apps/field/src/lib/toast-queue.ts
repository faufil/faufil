// The app's shared transient-message layer, as a pure queue.
//
// App Terrain had no toast at all: two pills hand-rolled inside the map screen ("Moyen
// localisé", "calcul d'itinéraire"), each with its own state, its own placement and no
// notion of what happens when a second one is due. Two messages in quick succession
// simply overlapped.
//
// The queue is therefore the substance of this module, not a detail: one message is
// visible at a time and the next starts only when the current one is done. Two POIs
// created back to back produce two toasts that follow each other — an acceptance
// requirement, and the reason this is a testable layer rather than a `setTimeout`
// in a component.
//
// The two existing pills are deliberately NOT migrated here (out of scope), but nothing
// in this design prevents it: a toast is a message with a tone and a duration, and an
// action is optional.

export type ToastTone = 'success' | 'pending' | 'warning' // Pending: waits for the network

export interface ToastAction {
	// i18n key for the button — never a rendered string, so the queue stays language-free.
	labelKey: string
	// Identifies what to replay. The host maps it back to a handler; keeping it opaque
	// here is what lets this module stay pure.
	actionId: string
}

export interface Toast {
	id: string
	// Pre-rendered message. Interpolation (the POI's name) happens at the call site,
	// which is where the translator lives.
	message: string
	tone: ToastTone
	// A toast that offers an action does not disappear on its own — see below.
	action?: ToastAction
}

export interface ToastQueueState {
	// The toast on screen, or null when nothing is showing.
	current: Toast | null
	pending: Toast[]
}

export const EMPTY_TOAST_QUEUE: ToastQueueState = { current: null, pending: [] }

export const TOAST_DURATION_MS = 2400

// A toast with an action must not vanish while the user is reaching for it — the
// « Réessayer » offered after a failed creation is the whole recovery path, and a 2.4s
// window to notice, read and hit it is a trap. Those stay until dismissed.
//
// A screen reader reading the message at voice speed loses the same race, action
// or not: a plain "en attente d'envoi" confirmation is already short to read in 2.4s, and
// unreadable in the time it takes TalkBack/VoiceOver to get through it. While one is
// active, every toast is treated like an action toast — stays until replaced or
// dismissed by hand — the caller (`ToastHost`) is what knows whether one is active.
export function toastDurationMs(toast: Toast, screenReaderActive = false): number | null {
	if (screenReaderActive) return null
	return toast.action ? null : TOAST_DURATION_MS
}

export function enqueueToast(state: ToastQueueState, toast: Toast): ToastQueueState {
	// Nothing showing — start immediately rather than making the first message wait for a
	// tick that has no reason to exist.
	if (state.current === null) return { current: toast, pending: state.pending }
	return { current: state.current, pending: [...state.pending, toast] }
}

// The current toast is done (timer elapsed, or dismissed by hand): the next one, if any,
// takes its place. This is the "s'enchaînent sans se recouvrir" rule, in one function.
export function advanceToastQueue(state: ToastQueueState): ToastQueueState {
	const [next, ...rest] = state.pending
	return { current: next ?? null, pending: rest }
}

// Dismiss a specific toast wherever it is. Used when the thing a toast was about stops
// being true — a retry succeeding makes its own failure warning stale, and leaving it up
// would tell the user something false.
export function dismissToast(state: ToastQueueState, id: string): ToastQueueState {
	if (state.current?.id === id) return advanceToastQueue(state)
	return { current: state.current, pending: state.pending.filter((toast) => toast.id !== id) }
}
