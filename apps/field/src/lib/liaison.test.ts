import {
	FAILURES_BEFORE_LOST,
	LIAISON_BANNER_GRACE_MS,
	type LiaisonState,
	initialLiaisonState,
	liaisonDurationMs,
	reduceLiaison,
	resolveLiaison,
	shouldShowLiaisonIndicator,
} from './liaison'

const T0 = new Date('2026-08-11T12:00:00Z')
const at = (secondsOffset: number) => new Date(T0.getTime() + secondsOffset * 1000)

function afterEvents(...events: Parameters<typeof reduceLiaison>[1][]): LiaisonState {
	return events.reduce(reduceLiaison, initialLiaisonState())
}

describe('Liaison state machine', () => {
	it('starts established, with no observed transition to date', () => {
		const state = initialLiaisonState()

		expect(state.status).toBe('established')
		// Not `at(0)`: an app that has observed nothing must not be able to claim a
		// duration. Rendering "coupé depuis 0 s" on launch would be a fabricated fact.
		expect(state.changedAt).toBeNull()
	})

	// The cheap, certain half: no transport ⇒ exchange is impossible, no need to wait
	// for two requests to fail.
	it('loses the Liaison immediately when the transport drops', () => {
		const state = afterEvents({ type: 'transport', online: false, at: at(5) })

		expect(state.status).toBe('lost')
		expect(state.changedAt).toEqual(at(5))
	})

	// On cellular an isolated failure is ordinary noise; a banner that blinks loses
	// its value as an alert.
	it('holds the Liaison after a single request failure', () => {
		const state = afterEvents({ type: 'requestFailed', at: at(5) })

		expect(state.status).toBe('established')
		expect(state.consecutiveFailures).toBe(1)
	})

	it('loses the Liaison on two consecutive failures, stamping the second', () => {
		const state = afterEvents(
			{ type: 'requestFailed', at: at(5) },
			{ type: 'requestFailed', at: at(20) },
		)

		expect(FAILURES_BEFORE_LOST).toBe(2)
		expect(state.status).toBe('lost')
		expect(state.changedAt).toEqual(at(20))
	})

	// This is the 11/08 case: the phone had active cellular for the whole six-minute
	// outage, so a transport-only indicator would have said "en ligne" throughout.
	it('loses the Liaison on repeated failures even while the transport is up', () => {
		const state = afterEvents(
			{ type: 'transport', online: true, at: at(0) },
			{ type: 'requestFailed', at: at(5) },
			{ type: 'requestFailed', at: at(20) },
		)

		expect(state.transportOnline).toBe(true)
		expect(state.status).toBe('lost')
	})

	it('restores the Liaison immediately on any success', () => {
		const state = afterEvents(
			{ type: 'requestFailed', at: at(5) },
			{ type: 'requestFailed', at: at(20) },
			{ type: 'requestSucceeded', at: at(30) },
		)

		expect(state.status).toBe('established')
		expect(state.changedAt).toEqual(at(30))
		expect(state.consecutiveFailures).toBe(0)
	})

	it('resets the failure count on a success, so the next drop needs two fresh failures', () => {
		const state = afterEvents(
			{ type: 'requestFailed', at: at(5) },
			{ type: 'requestSucceeded', at: at(10) },
			{ type: 'requestFailed', at: at(15) },
		)

		expect(state.status).toBe('established')
		expect(state.consecutiveFailures).toBe(1)
	})

	// The duration shown must count from the drop, not restart on every further
	// failure while it stays down.
	it('keeps the transition instant across further failures while already lost', () => {
		const state = afterEvents(
			{ type: 'requestFailed', at: at(5) },
			{ type: 'requestFailed', at: at(20) },
			{ type: 'requestFailed', at: at(40) },
			{ type: 'requestFailed', at: at(60) },
		)

		expect(state.changedAt).toEqual(at(20))
		expect(state.consecutiveFailures).toBe(4)
	})

	// Restoring here would resurrect the exact 11/08 lie — the transport was up the
	// whole time. Only a real exchange proves the exchange works.
	it('does not restore on the transport alone coming back', () => {
		const state = afterEvents(
			{ type: 'transport', online: false, at: at(5) },
			{ type: 'transport', online: true, at: at(20) },
		)

		expect(state.status).toBe('lost')
		expect(state.transportOnline).toBe(true)
	})

	it('restores once a request succeeds after the transport returns', () => {
		const state = afterEvents(
			{ type: 'transport', online: false, at: at(5) },
			{ type: 'transport', online: true, at: at(20) },
			{ type: 'requestSucceeded', at: at(22) },
		)

		expect(state.status).toBe('established')
		expect(state.changedAt).toEqual(at(22))
	})

	it('leaves the state untouched when a transport event repeats the same value', () => {
		const before = afterEvents({ type: 'transport', online: true, at: at(5) })
		const after = reduceLiaison(before, { type: 'transport', online: true, at: at(50) })

		expect(after.transportChangedAt).toEqual(before.transportChangedAt)
	})
})

describe('liaisonDurationMs', () => {
	it('measures how long the current status has held', () => {
		const state = afterEvents({ type: 'transport', online: false, at: at(0) })

		expect(liaisonDurationMs(state, at(20))).toBe(20_000)
		expect(liaisonDurationMs(state, at(720))).toBe(720_000)
	})

	// "coupé depuis 0 s" on a launch that has simply not tried anything yet would
	// invent a fact; the caller must render "no duration" instead.
	it('returns null while nothing has been observed', () => {
		expect(liaisonDurationMs(initialLiaisonState(), at(60))).toBeNull()
	})

	it('never returns a negative duration if the clock moves backwards', () => {
		const state = afterEvents({ type: 'transport', online: false, at: at(60) })

		expect(liaisonDurationMs(state, at(0))).toBe(0)
	})
})

describe('resolveLiaison — out-of-operation fallback', () => {
	// Outside an Operation nothing is sent, so a "lost" verdict earned from request
	// failures is a souvenir rather than a measurement. The transport is the only
	// thing still being observed, so it is the only honest answer.
	it('falls back to the transport alone outside an Operation', () => {
		const state = afterEvents(
			{ type: 'requestFailed', at: at(5) },
			{ type: 'requestFailed', at: at(20) },
		)
		expect(state.status).toBe('lost')

		expect(resolveLiaison(state, false).status).toBe('established')
	})

	it('still reports lost outside an Operation when the transport itself is down', () => {
		const state = afterEvents({ type: 'transport', online: false, at: at(5) })

		const resolved = resolveLiaison(state, false)
		expect(resolved.status).toBe('lost')
		// The duration comes from the transport's own transition, not from a
		// request-failure instant that is no longer what the verdict rests on.
		expect(resolved.changedAt).toEqual(at(5))
	})

	it('keeps the full verdict inside an Operation', () => {
		const state = afterEvents(
			{ type: 'requestFailed', at: at(5) },
			{ type: 'requestFailed', at: at(20) },
		)

		expect(resolveLiaison(state, true)).toBe(state)
	})

	// The projection must not destroy what was observed: re-entering an Operation
	// resumes from the real state rather than from a laundered one.
	it('does not mutate the underlying state, so re-entering an Operation resumes it', () => {
		const state = afterEvents(
			{ type: 'requestFailed', at: at(5) },
			{ type: 'requestFailed', at: at(20) },
		)

		resolveLiaison(state, false)

		expect(state.status).toBe('lost')
		expect(resolveLiaison(state, true).status).toBe('lost')
	})
})

describe('shouldShowLiaisonIndicator — banner grace delay', () => {
	it('never shows while established, whatever lostSince says', () => {
		expect(shouldShowLiaisonIndicator('established', at(0), at(999))).toBe(false)
	})

	it('does not show a lost verdict without an elapsed duration to judge it against', () => {
		expect(shouldShowLiaisonIndicator('lost', null, at(999))).toBe(false)
	})

	it('does not show before the grace delay has elapsed', () => {
		expect(LIAISON_BANNER_GRACE_MS).toBe(15_000)
		expect(shouldShowLiaisonIndicator('lost', at(0), at(14.9))).toBe(false)
	})

	it('shows once the grace delay has elapsed', () => {
		expect(shouldShowLiaisonIndicator('lost', at(0), at(15))).toBe(true)
	})
})
