// Liaison — "is this phone actually exchanging with the server right now?"
// (see the Liaison entry of the glossary).
//
// The whole point is that this is NOT the transport. On 11/08/2026 nothing reached
// the server for more than six minutes while the phone sat on active cellular:
// netinfo would have answered `isConnected: true, isInternetReachable: true` for the
// entire outage. A banner wired to the transport alone would have said "en ligne"
// throughout, the same lie as a green "Position transmise" shown while nothing goes out:
// the pill's fault moved one level up and made worse, because a cross-tab banner claiming
// all is well while nothing leaves is exactly the silence an operations tool must
// never produce.
//
// The transport is still a *source* of the verdict, and a valuable one: it is free,
// instantaneous, and its collapse almost always implies exchange is impossible — so
// it lets us conclude without waiting for a request to fail.
//
// The pure half of the concept, deliberately free of netinfo and react-query — the
// same split `connectivity-state.ts` uses, because importing
// @react-native-community/netinfo at all is enough to break a Jest run.
//
// The SSE channel cannot be a third source: `lib/trpc.ts` documents that
// `react-native-sse` exposes no `readyState`, so every SSE error surfaces as
// `connecting`, transient and terminal alike. Don't try.

// Two consecutive failures, not one: on cellular an isolated failure is ordinary
// noise, two in a row are a pattern. With a 15s timeout and serialized sends the
// verdict lands in about thirty seconds — slow, but it is the only path that covers
// the 11/08 case, and it stays within the "≤ 60s after a gap" target.
export const FAILURES_BEFORE_LOST = 2

export type LiaisonStatus = 'established' | 'lost'

export interface LiaisonState {
	status: LiaisonStatus
	// When the status last *changed*. The indicator has to say since when: "coupé
	// depuis 20 s" and "coupé depuis 12 min" do not call for the same reaction.
	// Null before anything has been observed at all.
	changedAt: Date | null
	// Consecutive request failures observed so far. Reset by any success.
	consecutiveFailures: number
	// The transport half, kept separately rather than folded into `status`, because
	// the out-of-operation fallback below needs to answer "what does the transport
	// alone say?" — which is unanswerable once the two are merged.
	transportOnline: boolean
	transportChangedAt: Date | null
}

export type LiaisonEvent =
	// The transport (netinfo) changed. `online: false` is decisive on its own.
	| { type: 'transport'; online: boolean; at: Date }
	// A request to the server completed, one way or the other.
	| { type: 'requestSucceeded'; at: Date }
	| { type: 'requestFailed'; at: Date }

export function initialLiaisonState(): LiaisonState {
	// Optimistic: an app that opens behind a banner it has no evidence for is worse
	// than one that takes a cycle to notice. `changedAt: null` marks "never observed",
	// which is what stops the indicator inventing a duration out of the launch time.
	return {
		status: 'established',
		changedAt: null,
		consecutiveFailures: 0,
		transportOnline: true,
		transportChangedAt: null,
	}
}

// The Liaison state machine. Pure, with no clock of its
// own — the caller passes `at`, which is what makes the transition instant testable.
export function reduceLiaison(state: LiaisonState, event: LiaisonEvent): LiaisonState {
	switch (event.type) {
		case 'transport': {
			// Referential identity when nothing moves is load-bearing, not a micro-
			// optimisation: `liaison-store.ts` uses it as its change signal, and this
			// reducer is fed by every GPS cadence in an Operation — allocating a fresh
			// object each time would re-render the banner subtree every couple of
			// seconds for a verdict that never changed.
			const transportChanged = state.transportOnline !== event.online
			if (!transportChanged && (event.online || state.status === 'lost')) return state
			const withTransport: LiaisonState = {
				...state,
				transportOnline: event.online,
				transportChangedAt: transportChanged ? event.at : state.transportChangedAt,
			}
			// Transport down ⇒ exchange is impossible. Decided immediately, without
			// waiting for two requests to fail: this is the cheap, certain half.
			if (!event.online) return transitionTo(withTransport, 'lost', event.at)
			// Transport back up is NOT by itself a restoration. It only means exchange
			// became *possible* again; whether it actually works is what a request
			// answers. Restoring here would resurrect the 11/08 lie — the phone had
			// transport throughout. react-query's `onlineManager` refetches on
			// reconnection, so a genuine success normally follows within seconds.
			return withTransport
		}
		case 'requestSucceeded': {
			// The overwhelmingly common case in an Operation: already established, no
			// failures pending. Returning `state` itself keeps the store silent (see the
			// transport branch above for why that matters).
			if (state.status === 'established' && state.consecutiveFailures === 0) return state
			// Asymmetric on purpose: one success restores immediately. An
			// alarmist banner that outlives the recovery does more damage than it
			// prevents, whereas a banner slow to appear only delays bad news.
			return { ...transitionTo(state, 'established', event.at), consecutiveFailures: 0 }
		}
		case 'requestFailed': {
			const consecutiveFailures = state.consecutiveFailures + 1
			if (consecutiveFailures < FAILURES_BEFORE_LOST) {
				return { ...state, consecutiveFailures }
			}
			return { ...transitionTo(state, 'lost', event.at), consecutiveFailures }
		}
	}
}

// Only stamps `changedAt` on a real change of status, so the duration the indicator
// shows keeps counting from the moment the Liaison actually dropped rather than
// restarting on every further failure while it stays down.
function transitionTo(state: LiaisonState, status: LiaisonStatus, at: Date): LiaisonState {
	if (state.status === status) return state
	return { ...state, status, changedAt: at }
}

// Outside an Operation nothing is sent, so nothing is observable
// beyond the transport ("la Liaison est plus fiable en opération qu'en dehors, et
// c'est assumé"). On the Operation-picker screen the request half of the machine has
// no traffic to feed it, so a verdict inherited from an earlier session would be a
// souvenir, not a measurement. Falling back to the transport alone is the honest
// answer: it is the only thing still being measured.
//
// A projection, not a mutation: the underlying state keeps accumulating so that
// re-entering an Operation resumes from what was actually observed.
export function resolveLiaison(state: LiaisonState, inOperation: boolean): LiaisonState {
	if (inOperation) return state
	const status: LiaisonStatus = state.transportOnline ? 'established' : 'lost'
	if (status === state.status) return state
	return { ...state, status, changedAt: state.transportChangedAt }
}

// How long the current status has held, in ms — the value behind "coupé depuis…".
// Null when nothing has been observed yet (`changedAt: null`), which a caller must
// render as "no duration" rather than as zero: "coupé depuis 0 s" on a launch that
// simply has not tried anything yet would be a fabricated fact.
export function liaisonDurationMs(state: LiaisonState, now: Date): number | null {
	if (!state.changedAt) return null
	return Math.max(0, now.getTime() - state.changedAt.getTime())
}

// How long the Liaison must be continuously lost before the cross-tab banner
// opens. A short cellular hole resolves in well under this, and the verdict itself
// (used by the transmission pill) already reacts instantly — only this banner
// waits, so it interrupts for something worth interrupting for rather than blinking
// open and shut every time the crew drives under a bridge.
export const LIAISON_BANNER_GRACE_MS = 15_000

// Whether the cross-tab banner should be visible — the pure decision, kept separate
// from the verdict itself (`state.status`) so the transmission pill can keep
// reading the instant, undamped verdict while only this banner is delayed.
//
// `lostSince` is deliberately a parameter, not read off a `LiaisonState`'s own
// `changedAt`: outside an Operation `resolveLiaison` can project a `lost` status with
// a null `changedAt` (the transport never explicitly transitioned), and the caller
// (`useLiaisonBannerVisible`) substitutes the moment it first observed `lost` in that
// case — see its own comment.
export function shouldShowLiaisonIndicator(
	status: LiaisonStatus,
	lostSince: Date | null,
	now: Date,
): boolean {
	if (status !== 'lost' || !lostSince) return false
	return now.getTime() - lostSince.getTime() >= LIAISON_BANNER_GRACE_MS
}
