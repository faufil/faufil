import { resolveRootScreen } from './root-screen'

// "which screen for which state", the arbitration that trapped users. A pending
// join link used to outrank everything on the logged-out side, so anyone who had opened
// one could no longer reach sign-in or forgot-password; killing the app was the only
// exit, and it erased the intent along the way.
const NONE = {
	hasSession: false,
	joinLinkId: null,
	resetPasswordToken: null,
	activeOperationId: null,
}

describe('resolveRootScreen', () => {
	describe('signed out', () => {
		it('shows login when nothing is pending', () => {
			expect(resolveRootScreen(NONE)).toBe('login')
		})

		it('shows account creation while a join link is pending', () => {
			expect(resolveRootScreen({ ...NONE, joinLinkId: 'join-1' })).toBe('join-create-account')
		})

		// The escape hatch, expressed as state: releasing the pending link is what puts
		// login — and the forgot-password screen it leads to — back within reach.
		it('falls back to login once the pending link is released', () => {
			expect(resolveRootScreen({ ...NONE, joinLinkId: null })).toBe('login')
		})

		// A reset-password token is one-shot and expires; the join intent now persists
		// and keeps, so the token goes first and the join is still there afterwards.
		it('lets a reset-password link win over a pending join', () => {
			expect(resolveRootScreen({ ...NONE, joinLinkId: 'join-1', resetPasswordToken: 'tok' })).toBe(
				'reset-password',
			)
		})
	})

	describe('signed in', () => {
		it('goes to the operations stack when nothing is pending', () => {
			expect(resolveRootScreen({ ...NONE, hasSession: true })).toBe('operations')
		})

		// The join survives the login it had to wait for — that is the whole point of
		// persisting it.
		it('hands off to the join confirmation when a link is pending', () => {
			expect(resolveRootScreen({ ...NONE, hasSession: true, joinLinkId: 'join-1' })).toBe(
				'join-operation',
			)
		})

		it('ignores a stale reset-password token once signed in', () => {
			expect(resolveRootScreen({ ...NONE, hasSession: true, resetPasswordToken: 'tok' })).toBe(
				'operations',
			)
		})
	})

	// Amendment — the condition is "is a device already tracking an
	// Operation locally", never "is there network". This is the exact case that was
	// missing: several Operations available, a session, and a tracked one among them.
	describe('resuming a tracked Operation', () => {
		it('opens straight on the map when an Operation is tracked locally', () => {
			expect(resolveRootScreen({ ...NONE, hasSession: true, activeOperationId: 'op-1' })).toBe(
				'resume-tracking',
			)
		})

		it('shows the picker when signed in but nothing is tracked', () => {
			expect(resolveRootScreen({ ...NONE, hasSession: true, activeOperationId: null })).toBe(
				'operations',
			)
		})

		it('lets a pending join link win over an in-progress tracking session', () => {
			expect(
				resolveRootScreen({
					...NONE,
					hasSession: true,
					activeOperationId: 'op-1',
					joinLinkId: 'join-1',
				}),
			).toBe('join-operation')
		})

		it('plays no part while signed out', () => {
			expect(resolveRootScreen({ ...NONE, activeOperationId: 'op-1' })).toBe('login')
		})
	})

	// A remembered link the server rejects must not become a prison: the screen renders
	// its error *and* an exit, and taking that exit clears the intent, so the next
	// launch starts from login rather than replaying the dead link.
	it('is driven only by whether a link is pending, never by whether it is valid', () => {
		expect(resolveRootScreen({ ...NONE, joinLinkId: 'revoked-link' })).toBe('join-create-account')
		expect(resolveRootScreen({ ...NONE, joinLinkId: null })).toBe('login')
	})
})
