// Fraîcheur — "is this position still telling me where someone is, or is it a
// souvenir?" (CONTEXT.md glossary).
//
// This lived in `apps/command/src/lib/presence.ts` and is promoted here because
// the App Terrain has the same notion. Two apps of the same product must
// not be able to disagree about when a position goes stale — a PC operator and
// the crew member they are talking to have to be looking at the same verdict.
//
// Only the **threshold and the tiering** are shared. Labels deliberately stay in
// each app: the PC says « en ligne / il y a 13 min », the field app phrases it for
// a phone screen, and forcing one wording on both would be a false economy.
//
// Freshness is derived from the business timestamp (`lastCapturedAt`), never from
// react-query's `dataUpdatedAt` — that measures when we *asked*, not when the fact
// was true, and it lies in exactly the dangerous case: a query refreshing happily
// every 15s can keep returning a Moyen last captured ten minutes ago.
//
// Reference data (POIs, Zones, type catalogs, roster) has no Fraîcheur at all:
// a POI created three hours ago is not stale, it is old.
// What is actually at stake there is "maybe I'm missing a recent one", which is a
// question of Liaison, not of freshness.

// 2 minutes, the existing staleness cutoff, unchanged by the promotion.
// `unknown` below is a display tier, not a second threshold.
export const STALE_AFTER_MS = 2 * 60 * 1000

export type PresenceTier = 'fresh' | 'stale' | 'unknown'

export function getPresenceTier(lastCapturedAt: Date | string | null | undefined): PresenceTier {
	if (!lastCapturedAt) return 'unknown'
	const elapsed = Date.now() - new Date(lastCapturedAt).getTime()
	return elapsed <= STALE_AFTER_MS ? 'fresh' : 'stale'
}
