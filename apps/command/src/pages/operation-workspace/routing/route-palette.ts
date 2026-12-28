// The colours of the Tournées, apart from the categorical palette
// of the Calques and Types. The first seven are that palette without its blue, which
// stays the colour of the Dépêche routes. The other seven were picked for a distance of
// at least 22 (CIELAB) from every other colour and from that blue, and a contrast of 3:1
// or more with the white number they carry, so they read on the light, IGN and aerial maps.
export const ROUTE_PALETTE = [
	'#008300', // green
	'#e87ba4', // magenta
	'#eda100', // yellow
	'#1baf7a', // aqua
	'#eb6834', // orange
	'#4a3aa7', // violet
	'#e34948', // red
	'#212121', // graphite
	'#aa00ff', // purple
	'#827717', // olive
	'#00838f', // teal
	'#a1887f', // taupe
	'#880e4f', // burgundy
	'#ff4081', // pink
] as const

// Assigned over the whole roster, sorted, so a Moyen keeps its colour when Tournées come
// and go and from one load to the next. From the 15th Moyen on the colours repeat.
export function routeColors(assetIds: ReadonlyArray<string>): Map<string, string> {
	const sorted = [...new Set(assetIds)].sort()
	return new Map(sorted.map((id, index) => [id, ROUTE_PALETTE[index % ROUTE_PALETTE.length]]))
}

// A Moyen of the second series: an earlier Moyen of the roster has the same colour. Its
// numbers get a thicker white outline to tell the two Tournées apart.
export function repeatsColor(colors: ReadonlyMap<string, string>, assetId: string): boolean {
	const color = colors.get(assetId)
	return [...colors].some(([id, other]) => other === color && id < assetId)
}

// The Tailwind outline of a numbered disc, thicker for the second series.
export function routeNumberBorder(repeated: boolean): string {
	return repeated ? 'border-[3.5px] border-white' : 'border-2 border-white'
}

// Pixel geometry of `MoyenStartMarker`, measured from the Moyen's position: the dot, the
// stem above it, then the name. A number disc is 22 px wide; a name is estimated from its
// length (text-xs, about 6.5 px a character, plus padding and border).
export const START_DOT_RADIUS = 4
const STEM = 24
const NAME_HEIGHT = 24
const NUMBER_RADIUS = 11

const nameWidth = (name: string) => name.length * 6.5 + 16

// The name passes under the position when a number would cover it or its stem.
// Positions are screen pixels, y growing downwards.
export function nameGoesBelow(
	start: { x: number; y: number },
	name: string,
	numbers: ReadonlyArray<{ x: number; y: number }>,
): boolean {
	const top = start.y - START_DOT_RADIUS - STEM - NAME_HEIGHT - NUMBER_RADIUS
	const bottom = start.y - START_DOT_RADIUS
	const half = nameWidth(name) / 2 + NUMBER_RADIUS
	return numbers.some(
		(point) => Math.abs(point.x - start.x) <= half && point.y >= top && point.y <= bottom,
	)
}
