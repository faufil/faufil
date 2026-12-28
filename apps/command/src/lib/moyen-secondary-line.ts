import { type AssetStatusCode, STALE_AFTER_MS } from '@faufil/domain'

import type { DispatchProgress } from './dispatch-progress'

// What the second line of a Moyen's card says, decided here and
// only here so the card, the compact view and the map badge can never
// disagree about a colour or about which element gives way to « Vu il y a… ».

const MINUTE_MS = 60_000
export const LAST_SEEN_WARNING_MS = 10 * MINUTE_MS
export const LAST_SEEN_DANGER_MS = 60 * MINUTE_MS
// A crew member's battery turns amber strictly below this level.
export const LOW_BATTERY_PERCENT = 25

export type SecondaryTone = 'muted' | 'warning' | 'danger'

// The two statuses where silence is the expected state: never alarming, always grey.
function isOutOfPlay(code: AssetStatusCode | null | undefined): boolean {
	return code === 'unavailable' || code === 'out_of_service'
}

// Grey up to 10 minutes, amber from 10 minutes, red from 1 hour; always grey for an
// Indisponible or Hors service Moyen, whose silence is not news.
export function lastSeenTone(
	ageMs: number,
	statusCode: AssetStatusCode | null | undefined,
): SecondaryTone {
	if (isOutOfPlay(statusCode)) return 'muted'
	if (ageMs >= LAST_SEEN_DANGER_MS) return 'danger'
	if (ageMs >= LAST_SEEN_WARNING_MS) return 'warning'
	return 'muted'
}

export function isLowBattery(level: number | null | undefined): boolean {
	return level != null && level < LOW_BATTERY_PERCENT
}

export type SecondaryPart =
	// En route: arrow, destination, then distance and ETA (both gone once the position is
	// too old to trust, the destination stays).
	| {
			kind: 'destination'
			name: string
			distanceMeters: number | null
			durationSeconds: number | null
			approximate: boolean
	  }
	// Active on a POI: pin, name, and since when the Moyen has been there.
	| { kind: 'onSite'; name: string; since: Date | null }
	// Available: the lowest battery among the crew (the crew itself shows as photos).
	| { kind: 'battery'; lowestBattery: number }
	| { kind: 'lastSeen'; tone: SecondaryTone; since: Date | null }

export interface SecondaryLineInput {
	statusCode: AssetStatusCode | null | undefined
	destination: DispatchProgress | null
	// The lowest battery level among the crew who reported one.
	lowestBattery: number | null
	lastCapturedAt: Date | undefined
	now: number
}

// What leads the line: where the Moyen is going, where it is, or its crew's lowest battery.
function leadingPart(input: SecondaryLineInput, tooOld: boolean): SecondaryPart | null {
	const { statusCode, destination, lowestBattery } = input
	if (destination && statusCode === 'active') {
		return destination.kind === 'poi'
			? { kind: 'onSite', name: destination.poiName, since: destination.arrivedAt }
			: null
	}
	if (destination) {
		return {
			kind: 'destination',
			name: destination.poiName,
			distanceMeters: tooOld ? null : destination.distanceMeters,
			durationSeconds: tooOld ? null : destination.durationSeconds,
			approximate: destination.approximate,
		}
	}
	if (statusCode === 'available' && lowestBattery != null && !tooOld) {
		return { kind: 'battery', lowestBattery }
	}
	return null
}

export function secondaryLineParts(input: SecondaryLineInput): SecondaryPart[] {
	const { statusCode, lastCapturedAt, now } = input
	if (isOutOfPlay(statusCode)) {
		return [{ kind: 'lastSeen', tone: 'muted', since: lastCapturedAt ?? null }]
	}
	const ageMs = lastCapturedAt ? now - lastCapturedAt.getTime() : null
	const tooOld = ageMs != null && ageMs >= LAST_SEEN_WARNING_MS
	const leading = leadingPart(input, tooOld)
	const parts: SecondaryPart[] = leading ? [leading] : []
	if (ageMs != null && ageMs > STALE_AFTER_MS && lastCapturedAt) {
		parts.push({ kind: 'lastSeen', tone: lastSeenTone(ageMs, statusCode), since: lastCapturedAt })
	}
	return parts
}

// The Sortie en solo chip: neutral while the Check-in is not due, amber
// during the grace delay, red once the « Check-in manqué » Alerte is open, neutral again
// while a gap in coverage was announced.
export type SoloChip =
	| { state: 'ok'; tone: 'muted'; remainingMs: number }
	| { state: 'grace' | 'missed'; tone: 'warning' | 'danger'; overdueMs: number }
	| { state: 'noNetwork'; tone: 'muted'; until: Date }

export function soloChip(
	outing: { nextCheckInDueAt: string | Date; noNetworkUntil: string | Date | null },
	missedAlertOpen: boolean,
	now: number,
): SoloChip {
	if (outing.noNetworkUntil && new Date(outing.noNetworkUntil).getTime() > now) {
		return { state: 'noNetwork', tone: 'muted', until: new Date(outing.noNetworkUntil) }
	}
	const dueAt = new Date(outing.nextCheckInDueAt).getTime()
	if (now < dueAt) return { state: 'ok', tone: 'muted', remainingMs: dueAt - now }
	return missedAlertOpen
		? { state: 'missed', tone: 'danger', overdueMs: now - dueAt }
		: { state: 'grace', tone: 'warning', overdueMs: now - dueAt }
}

// « X dispo sur N » in a Team's header: the Moyens whose status is Disponible.
export function countAvailableAssets(
	assets: { statusId: string | null }[],
	statuses: { id: string; code: AssetStatusCode | null }[],
): number {
	const availableIds = new Set(statuses.filter((s) => s.code === 'available').map((s) => s.id))
	return assets.filter((asset) => asset.statusId !== null && availableIds.has(asset.statusId))
		.length
}
