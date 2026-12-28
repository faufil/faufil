// Two markers whose projected centres fall within this many screen pixels
// count as a co-located pile and get permanently fanned out. The single source of both
// the collision threshold *and* the fan-out ring's spacing (see `computeSpiderfyOffsets`'s
// `separationPx`) — they used to be two unrelated constants (30 here, 50 baked into the
// spiderfy ring) that could drift apart; now they are one.
// Bumped from the old 24px circle to the oriented marker's footprint,
// so piles keep detecting as reliably as markers now visually overlap. Inchangé au
// passage à la goutte : sa largeur (ASSET_MARKER_TEARDROP_WIDTH, 24) et son ventre
// (2 x ASSET_MARKER_TEARDROP_RADIUS, 21) restent du même ordre, et retoucher ce seuil
// déplacerait le déclenchement du fan-out pour un changement purement visuel.
export const MARKER_COLLISION_PX = 30

// The collision/spiderfy/label-layout machinery treats every point
// marker on the map (Moyen and POI) as one opaque-id set. These two helpers are the only
// place that ever knows the prefix convention; everything downstream (asset-spiderfy.ts,
// asset-label-layout.ts) stays ignorant of "asset" vs "poi". A message has no marker of
// its own: its bubble opens above its Moyen's.
export type MarkerRefKind = 'asset' | 'poi'

export function markerRefKey(kind: MarkerRefKind, id: string): string {
	return `${kind}:${id}`
}

export function parseMarkerRefKey(key: string): { kind: MarkerRefKind; id: string } {
	const separatorIndex = key.indexOf(':')
	return { kind: key.slice(0, separatorIndex) as MarkerRefKind, id: key.slice(separatorIndex + 1) }
}
