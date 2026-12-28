// The one message bubble on the PC map, as pure state. Independent of
// React and of the wall clock (`nowMs` always comes from the caller).

/** The bubble's bar fills over 10 s of time not held, then the bubble closes. */
export const BUBBLE_DURATION_MS = 10_000

// One bubble at a time. A new message replaces the one shown, counts the others and
// restarts the bar, unless the bubble is held (hovered or focused): then the text being
// read stays and only the count moves. Time is kept as "remaining" plus "running since",
// so a hold stops it and a release resumes it where it was.
export interface BubbleQueueState {
	openId: string | null
	othersCount: number
	// Bumps on every fresh start of the bar (React key of the progress bar).
	cycle: number
	remainingMs: number
	// `null` while held or closed.
	runningSinceMs: number | null
	held: boolean
}

export const INITIAL_BUBBLE_QUEUE_STATE: BubbleQueueState = {
	openId: null,
	othersCount: 0,
	cycle: 0,
	remainingMs: 0,
	runningSinceMs: null,
	held: false,
}

export type BubbleQueueEvent =
	| { type: 'arrived'; id: string; nowMs: number }
	// The croix, Échap, a map click, or opening the fil.
	| { type: 'closed'; id: string }
	| { type: 'held'; nowMs: number }
	| { type: 'released'; nowMs: number }
	// The caller's timer: closes only if the remaining time has really run out.
	| { type: 'expired'; nowMs: number }

export function remainingBubbleMs(state: BubbleQueueState, nowMs: number): number {
	if (state.runningSinceMs === null) return state.remainingMs
	return Math.max(0, state.remainingMs - (nowMs - state.runningSinceMs))
}

function freshBubble(state: BubbleQueueState, id: string, othersCount: number, nowMs: number) {
	return {
		openId: id,
		othersCount,
		cycle: state.cycle + 1,
		remainingMs: BUBBLE_DURATION_MS,
		runningSinceMs: nowMs,
		held: false,
	}
}

function arrive(state: BubbleQueueState, id: string, nowMs: number): BubbleQueueState {
	if (state.openId === null) return freshBubble(state, id, 0, nowMs)
	if (state.held) return { ...state, othersCount: state.othersCount + 1 }
	return freshBubble(state, id, state.othersCount + 1, nowMs)
}

// The clock events: hold, release, and the caller's timer.
function reduceClock(
	state: BubbleQueueState,
	event: Extract<BubbleQueueEvent, { type: 'held' | 'released' | 'expired' }>,
): BubbleQueueState {
	if (event.type === 'released') {
		return state.held ? { ...state, held: false, runningSinceMs: event.nowMs } : state
	}
	if (state.openId === null || state.held) return state
	const remainingMs = remainingBubbleMs(state, event.nowMs)
	if (event.type === 'held') return { ...state, held: true, remainingMs, runningSinceMs: null }
	if (remainingMs <= 0) return INITIAL_BUBBLE_QUEUE_STATE
	// Early (wall clock stepped back or coarse): a new object, so the caller re-arms a timer.
	return { ...state, remainingMs, runningSinceMs: event.nowMs }
}

export function reduceBubbleQueue(
	state: BubbleQueueState,
	event: BubbleQueueEvent,
): BubbleQueueState {
	switch (event.type) {
		case 'arrived':
			return arrive(state, event.id, event.nowMs)
		case 'closed':
			return state.openId === event.id ? INITIAL_BUBBLE_QUEUE_STATE : state
		default:
			return reduceClock(state, event)
	}
}
