// The "Moi" tab's transmission badge, decided honestly.
//
// Before this the pill was green whenever GPS permission was granted, so it
// claimed "Position transmise" even with "Dernier envoi : Jamais" three lines
// below. The verdict now reads the same sources as those lines: whether a send is
// known, whether one was accepted since launch, and the Liaison state (the
// single "hors ligne" notion — do not invent a parallel one here).
//
// No "never sent": after a relaunch the app cannot claim it. Until a send is
// accepted again the badge waits (amber): green on yesterday's time would be a lie.
// Pure and clock-free (same split as liaison.ts), so trivially unit-testable.
import type { LiaisonStatus } from './liaison'

export type TransmissionBadgeState =
	// Sending normally: accepted since launch, Liaison established. The only green state.
	| 'transmitting'
	// Liaison dropped (≥ FAILURES_BEFORE_LOST misses). "Position périmée".
	| 'stalled'
	// No send accepted since launch yet — « En attente d'envoi ».
	| 'waiting'
	// Deliberately paused (`unavailable`) — the app isn't trying to transmit.
	| 'paused'

export function resolveTransmissionBadge(input: {
	isPaused: boolean
	hasKnownSend: boolean // for this Operation, read back from storage or seen this launch
	hasSentSinceLaunch: boolean
	liaisonStatus: LiaisonStatus
}): TransmissionBadgeState {
	// A deliberate pause wins over everything: nothing is meant to transmit, so a
	// dropped Liaison or an empty history isn't an anomaly to flag.
	if (input.isPaused) return 'paused'
	// "Périmée" needs a known send; one seen this launch is known.
	const hasKnownSend = input.hasKnownSend || input.hasSentSinceLaunch
	if (hasKnownSend && input.liaisonStatus === 'lost') return 'stalled'
	if (!input.hasSentSinceLaunch) return 'waiting'
	return 'transmitting'
}
