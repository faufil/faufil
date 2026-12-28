// A stale Moyen (the `getPresenceTier` tier) is the *most* interesting
// marker on the map, not the least: it's the one that needs a call. Dimming it to 0.6
// opacity borrowed the visual grammar of `attenuated` (out-of-focus, 0.4) — "less
// important" — and said the opposite of what staleness means. `attenuated` stays the
// only legitimate reason to dim this marker; staleness is signalled elsewhere (the
// pulsed halo, the presence chip, the hover label), never by opacity. Deliberately
// takes only `attenuated` — no `tier` parameter — so the stale case can't sneak back in
// through this function's signature.
export function resolveAssetMarkerOpacity(attenuated: boolean | undefined): number {
	return attenuated ? 0.4 : 1
}
