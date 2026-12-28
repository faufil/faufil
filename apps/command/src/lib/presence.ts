// Operation workspace re-skin — 3-tier presence, one real threshold (matches
// the existing 2-minute staleness cutoff exactly; "unknown" is a display
// tier only, not a second threshold).
//
// The threshold and the tiering now live in `@faufil/domain`, so the
// App Terrain resolves freshness against the exact same cutoff instead of inventing
// a second one. Re-exported here rather than having every call site re-import:
// `presence-dot.tsx`, `equipes-panel.tsx` and `operation-map.tsx` all read them from
// this module, and the display helpers below (which stay PC-specific)
// belong next to them.
import type { PresenceTier } from '@faufil/domain'
import { formatAgeSince } from '@faufil/i18n'

export { STALE_AFTER_MS, getPresenceTier, type PresenceTier } from '@faufil/domain'

// Kept for callers that genuinely want a minute count; the *label* below no
// longer goes through it, because a day-old position read « il y a 1447 min ».
export function minutesSince(lastCapturedAt: Date | string): number {
	return Math.max(0, Math.floor((Date.now() - new Date(lastCapturedAt).getTime()) / 60_000))
}

// The human-readable presence text for a tier: the exact wording the
// PresenceDot already put in its tooltip, extracted so it can be shown as visible
// text next to a Moyen's name without duplicating the ternary or re-deriving the
// minutes. `t` is passed in (rather than importing i18n) so this stays a pure,
// React-free helper testable without a render.
export function presenceLabel(
	t: (key: string, options?: Record<string, unknown>) => string,
	tier: PresenceTier,
	lastCapturedAt: Date | string | null | undefined,
): string {
	if (tier === 'fresh') return t('workspace.presence.online')
	if (tier === 'stale' && lastCapturedAt) {
		return t('workspace.presence.staleSince', {
			age: formatAgeSince(t, new Date(lastCapturedAt)),
		})
	}
	return t('workspace.presence.never')
}

// The compact form of the freshness, for the Moyen block's new third line (and
// the crew list that will reuse it). Same three tiers as presenceLabel, but the stale
// tier collapses to just the escalating age (« 13 min », « 2 h », « 3 j », via the
// shared age helper) instead of the full sentence — that full sentence is the *tooltip*
// (presenceLabel), shown on hover, so both keep one shared wording. Fresh and never each
// keep a short word so all three tiers stay legible at a glance.
export function presenceCompactLabel(
	t: (key: string, options?: Record<string, unknown>) => string,
	tier: PresenceTier,
	lastCapturedAt: Date | string | null | undefined,
): string {
	if (tier === 'fresh') return t('workspace.presence.online')
	if (tier === 'stale' && lastCapturedAt) return formatAgeSince(t, new Date(lastCapturedAt))
	return t('workspace.presence.neverShort')
}

// Whether the freshness chip (`presenceCompactLabel`) earns its width next to
// a Moyen's name. A fresh tier is redundant with the presence dot right next to it
// (both would say "online"); the chip only carries new information once there's an
// age ("4 h") or a "never" to read, i.e. any tier other than fresh.
export function showPresenceChip(tier: PresenceTier): boolean {
	return tier !== 'fresh'
}
