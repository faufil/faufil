// The amber « Position périmée » / « En attente d'envoi » row on Moi (maquette 11).
// Same states as `resolveTransmissionBadge`, the one Plus shows. Pure: the one-minute delay
// before it appears is `useSustained`'s.
import type { TransmissionBadgeState } from './transmission-badge'

export type MePositionWarning = 'stalled' | 'waiting'

export function resolveMePositionWarning(input: {
	badge: TransmissionBadgeState
	operationClosed: boolean
	// The location banner already says it.
	locationDenied: boolean
}): MePositionWarning | null {
	if (input.operationClosed || input.locationDenied) return null
	// `paused` (Indisponible) and `transmitting` are not an anomaly.
	return input.badge === 'stalled' || input.badge === 'waiting' ? input.badge : null
}
