// The one place the Liaison verdict lives for a whole process, so every tab
// reads the same answer rather than each screen deriving its own.
// A module-level store rather than React context: the position pipeline that feeds it is
// not inside the React tree. That pipeline is now the SDK's own native
// HTTP service, whose outcomes reach us through `onHttp` in transistorsoft-provider.ts —
// further outside React than ever. A context would simply be unreachable from there.
//
// Why the position pipeline is the important source: in an Operation it is a free,
// permanent heartbeat — a send every GPS cadence, whose outcome is precisely the
// "does exchange actually work" question the Liaison asks. react-query
// traffic feeds it too, but it is bursty and screen-dependent; positions are not.
import { type LiaisonState, initialLiaisonState, reduceLiaison } from './liaison'
import { requestOutboxDrain } from './outbox-retry-bus'

let state: LiaisonState = initialLiaisonState()
const listeners = new Set<() => void>()

function emit(next: LiaisonState): void {
	// Referential equality is the change signal: `reduceLiaison` returns the same object
	// when nothing moved, so an unchanged verdict costs no re-render (fed every GPS cadence).
	if (next === state) return
	// Back to good restarts the outbox now, as a tap on the banner does.
	const restored = state.status === 'lost' && next.status === 'established'
	state = next
	for (const listener of listeners) listener()
	if (restored) requestOutboxDrain()
}

export function getLiaisonState(): LiaisonState {
	return state
}

export function subscribeToLiaison(listener: () => void): () => void {
	listeners.add(listener)
	return () => {
		listeners.delete(listener)
	}
}

// `now` is injectable so a test can pin the transition instant.
export function recordRequestSucceeded(now: Date = new Date()): void {
	emit(reduceLiaison(state, { type: 'requestSucceeded', at: now }))
}

export function recordRequestFailed(now: Date = new Date()): void {
	emit(reduceLiaison(state, { type: 'requestFailed', at: now }))
}

export function recordTransport(online: boolean, now: Date = new Date()): void {
	emit(reduceLiaison(state, { type: 'transport', online, at: now }))
}

// Test-only reset (same precedent as `__resetPositionReportQueueForTests`).
export function __resetLiaisonForTests(): void {
	state = initialLiaisonState()
	listeners.clear()
}
