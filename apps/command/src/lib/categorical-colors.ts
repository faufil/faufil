// Validated 8-slot categorical palette (dataviz skill's reference palette,
// light-mode values — the map itself never reacts to the app's dark-mode
// toggle, see MAP_STYLE_URL/existing trail color in operation-map.tsx, so
// there's no separate dark variant here either). Order is fixed, never
// cycled: only the first 4 slots (blue/green/magenta/yellow) pass the
// simultaneous "all pairs visible at once" CVD check — beyond that, distinct
// hues still exist but rely on the accompanying legend (name label) as
// secondary encoding, per the palette's own documented floor.
const CATEGORICAL_PALETTE = [
	'#2a78d6', // blue
	'#008300', // green
	'#e87ba4', // magenta
	'#eda100', // yellow
	'#1baf7a', // aqua
	'#eb6834', // orange
	'#4a3aa7', // violet
	'#e34948', // red
] as const

// Assigns one color per id, in a stable order independent of fetch/arrival
// order (color follows the entity, not its rank) — ids are sorted before
// indexing so the same id always lands on the same slot across reloads.
export function assignCategoricalColors(ids: ReadonlyArray<string>): Map<string, string> {
	const sorted = [...new Set(ids)].sort()
	return new Map(
		sorted.map((id, index) => [id, CATEGORICAL_PALETTE[index % CATEGORICAL_PALETTE.length]]),
	)
}

// The Nth palette slot directly, for callers that need one color rather than
// a full id→color assignment — e.g. a create-form's default color swatch,
// so quickly adding several Types in one sitting doesn't leave them all on
// the input's own hardcoded default.
export function categoricalColorAt(index: number): string {
	return CATEGORICAL_PALETTE[index % CATEGORICAL_PALETTE.length]
}
