// Which screen the root navigator shows, as a pure decision so the arbitration
// can be tested without mounting a navigator. RootNavigator (App.tsx) renders whatever
// this returns; the branching used to be inline `? :` chains that nothing could reach.
//
// The bug this exists to prevent: a pending join link took precedence over *everything*
// on the logged-out side, so a user who had opened one — valid or not — could never
// reach the sign-in or forgot-password screens again. The only way out was to kill the
// app, which also erased the intent, since it was only ever held in memory.

export interface RootScreenState {
	hasSession: boolean
	// Persisted, so it survives a restart between the join link and the
	// sign-in link that follows it.
	joinLinkId: string | null
	resetPasswordToken: string | null
	// Amendment — the Operation this device is already transmitting for,
	// read from local storage (active-operation.ts) before the first render, never from
	// a query. Its mere presence is the whole condition for opening straight on the
	// map: not "is there network", which is what sent a device with several available
	// Operations back to the picker even while it was actively tracking one of them.
	activeOperationId: string | null
}

export type RootScreen =
	// Signed in, with a join pending: confirm and join (opening the link is
	// never consent by itself). Outranks an in-progress tracking session: scanning a
	// join link is a fresh, deliberate action that means to go somewhere else.
	| 'join-operation'
	// Signed in, already tracking an Operation locally: open straight on its
	// map. The picker list is skipped entirely — no flash of it, no request to wait on
	// — network reachability plays no part in this decision.
	| 'resume-tracking'
	// Signed in, nothing pending, nothing tracked: the picker is genuinely a choice.
	| 'operations'
	// Signed out, a reset-password link in hand — it outranks a pending join because it
	// is a one-shot token that expires, where the join intent now persists and keeps.
	| 'reset-password'
	// Signed out, with a join pending: create an account on the spot.
	| 'join-create-account'
	// Signed out, nothing pending.
	| 'login'

export function resolveRootScreen(state: RootScreenState): RootScreen {
	if (state.hasSession) {
		if (state.joinLinkId) return 'join-operation'
		return state.activeOperationId ? 'resume-tracking' : 'operations'
	}
	if (state.resetPasswordToken) return 'reset-password'
	return state.joinLinkId ? 'join-create-account' : 'login'
}
