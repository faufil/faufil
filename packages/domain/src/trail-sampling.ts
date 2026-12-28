// The map trail — server-side downsampling of an Asset's raw position
// history into a bounded, roughly even-in-time set of points that spans the
// *whole* requested window.
//
// Why this exists: a history row is written per position recompute (≈ per GPS
// report, unthrottled — see realtime.ts), so an active Asset accumulates
// thousands of rows over a 24h window. The trail only needs a few hundred
// points to draw. The previous inline sampler capped at the newest 200 points
// with a fixed user step, which — combined with the query only fetching the
// newest N rows — silently truncated a "24h" trail to roughly the last hour of
// movement, no matter the window the user picked. This spreads a bounded number
// of points across the actual window instead.

export interface TrailSamplingOptions {
	// Total span of the requested window in ms (e.g. Date.now() - since). Used to
	// derive a floor on the step so `maxPoints` points cover the whole window
	// rather than bunching up in the most recent slice.
	windowMs: number
	// The user's chosen smoothing step in ms (0 = "no smoothing"). The effective
	// step is the larger of this and the window-derived floor, so a fine (or
	// zero) smoothing choice can't blow past `maxPoints` on a long window.
	userStepMs: number
	// Hard cap on returned points (per Asset). The returned trail has at most
	// this many points.
	maxPoints: number
}

// Downsamples one Asset's history. Input must be ordered newest-first (the
// order the DB query returns with `ORDER BY captured_at DESC`); output is
// oldest-first, the order the trail LineString is drawn in (so a `line-progress`
// gradient runs old -> new). Keeps the newest point, then walks backwards
// keeping the next point at least `effectiveStep` older than the last kept one.
//
// Steps by `capturedAt` (when the GPS fix was taken), not `computedAt` (when the
// server processed it). Those agree while reports arrive promptly, and diverge badly
// when they do not: ~300 buffered positions flushed at once share a `computedAt` spread
// over a couple of minutes, so a step derived from the requested window (possibly hours)
// discarded nearly all of them and kept only the ends of the burst. The middle of the
// trip was not mis-computed — it was sampled out of existence.
export function sampleTrailHistory<T extends { capturedAt: Date }>(
	rowsNewestFirst: readonly T[],
	{ windowMs, userStepMs, maxPoints }: TrailSamplingOptions,
): T[] {
	if (rowsNewestFirst.length === 0 || maxPoints <= 0) return []

	// Spread `maxPoints` evenly across the window; never finer than the user's
	// smoothing choice. `windowMs <= 0` (degenerate) leaves the floor at 0, so
	// the user step alone governs.
	const windowFloorStepMs = windowMs > 0 ? Math.ceil(windowMs / maxPoints) : 0
	const effectiveStepMs = Math.max(userStepMs, windowFloorStepMs)

	const kept: T[] = []
	let lastKeptTime = Number.POSITIVE_INFINITY
	for (const row of rowsNewestFirst) {
		const time = row.capturedAt.getTime()
		if (kept.length === 0 || lastKeptTime - time >= effectiveStepMs) {
			kept.push(row)
			lastKeptTime = time
		}
		if (kept.length >= maxPoints) break
	}
	kept.reverse()
	return kept
}

// Whether the raw-row fetch that feeds the sampler above hit
// its cap. `position.listHistory`'s query LIMITs to `requestedAssetCount * capPerAsset` rows
// *total* (not partitioned per Asset — see that query's own comment), so the fetched count
// landing exactly on that LIMIT is the only signal available from the row count alone that
// rows inside [since, until] were silently dropped rather than sampled. Extracted as a pure
// function so the cap-hit case is testable without inserting `capPerAsset` rows for real.
export function isTrailFetchTruncated(
	fetchedRowCount: number,
	requestedAssetCount: number,
	capPerAsset: number,
): boolean {
	if (requestedAssetCount <= 0) return false
	return fetchedRowCount >= requestedAssetCount * capPerAsset
}
