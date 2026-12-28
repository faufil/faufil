// Moyen names on the map: cut at 20 characters with « … », full name in the tooltip.
export const MARKER_LABEL_MAX_CHARS = 20

export function truncateMarkerLabel(name: string): string {
	const chars = [...name]
	if (chars.length <= MARKER_LABEL_MAX_CHARS) return name
	return `${chars.slice(0, MARKER_LABEL_MAX_CHARS).join('').trimEnd()}…`
}
