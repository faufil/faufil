import type { AssetStatusCode } from '@faufil/domain'

import type { MoyenAlarmCause } from './moyen-alarm'
import { lastSeenTone, soloChip } from './moyen-secondary-line'

// The fixed-place badges of a Moyen's map marker. Each badge reads the
// same rule as the card (moyen-secondary-line.ts, moyen-alarm.ts), so map and list never
// disagree.

export type MarkerBadgeTone = 'warning' | 'danger'

export interface AssetMarkerBadges {
	// Top left: unread messages of the Moyen's fil; 0 renders nothing.
	unread: number
	// Top right: position age, amber from 10 minutes, red from 1 hour.
	stale: MarkerBadgeTone | null
	// Bottom left: Sortie en solo. `ok` covers both « dans les temps » and « hors réseau ».
	solo: 'ok' | 'grace' | null
	// Bottom left too: the open Alerte, in place of the Sortie badge (as in the list).
	alarm: MoyenAlarmCause | null
}

export const NO_MARKER_BADGES: AssetMarkerBadges = {
	unread: 0,
	stale: null,
	solo: null,
	alarm: null,
}

export interface AssetMarkerBadgesInput {
	statusCode: AssetStatusCode | null | undefined
	lastCapturedAt: Date | undefined
	unread: number
	soloOuting: { nextCheckInDueAt: string | Date; noNetworkUntil: string | Date | null } | undefined
	// The Moyen's open Alerte, from `alarmsByAsset` (battery_low never counts).
	alarm: MoyenAlarmCause | null
	now: number
	// A replayed marker is a snapshot: no age, no live state.
	replay: boolean
}

export function assetMarkerBadges(input: AssetMarkerBadgesInput): AssetMarkerBadges {
	if (input.replay) return NO_MARKER_BADGES
	const ageMs = input.lastCapturedAt ? input.now - input.lastCapturedAt.getTime() : null
	const tone = ageMs === null ? 'muted' : lastSeenTone(ageMs, input.statusCode)
	return {
		unread: Math.max(0, input.unread),
		stale: tone === 'muted' ? null : tone,
		solo: input.soloOuting && !input.alarm ? soloBadge(input.soloOuting, input.now) : null,
		alarm: input.alarm,
	}
}

// Only called without an open Alerte, so an overdue Check-in is still in its grace delay.
function soloBadge(
	outing: NonNullable<AssetMarkerBadgesInput['soloOuting']>,
	now: number,
): AssetMarkerBadges['solo'] {
	return soloChip(outing, false, now).state === 'grace' ? 'grace' : 'ok'
}

export function hasMarkerBadge(badges: AssetMarkerBadges): boolean {
	return badges.unread > 0 || badges.stale !== null || badges.solo !== null || badges.alarm !== null
}

// How far the badges reach past the marker's own collision radius. A badged marker keeps
// this much more room from its neighbours.
export const MARKER_BADGE_PAD_PX = 8

// Unread count per Moyen, from the `message.threads` list.
export function unreadByAsset(
	threads: readonly { targetType: string; targetAssetId: string | null; unreadCount: number }[],
): Map<string, number> {
	const byAsset = new Map<string, number>()
	for (const thread of threads) {
		if (thread.targetType !== 'asset' || !thread.targetAssetId || thread.unreadCount <= 0) continue
		byAsset.set(thread.targetAssetId, (byAsset.get(thread.targetAssetId) ?? 0) + thread.unreadCount)
	}
	return byAsset
}
