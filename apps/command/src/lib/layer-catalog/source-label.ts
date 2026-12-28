import type { CatalogSourceEntry } from './convert-types'

// Provider short label (the Calques control shows it next to the layer name).
const PROVIDER_BY_ID_PREFIX: Array<[RegExp, string]> = [
	[/(^|-)ign(-|$)/, 'IGN'],
	[/swisstopo/, 'swisstopo'],
	[/(^|-)osm(-|$)|openstreetmap/, 'OSM'],
]

const SOURCE_LABEL_MAX_LENGTH = 40

export function deriveSourceLabel(entry: Pick<CatalogSourceEntry, 'id' | 'attribution'>): string {
	for (const [pattern, label] of PROVIDER_BY_ID_PREFIX) {
		if (pattern.test(entry.id)) return label
	}
	const cleaned = entry.attribution
		.replace(/[©]|\(c\)/gi, ' ')
		.replace(/^\s*sources?\s*:\s*/i, '')
		.replace(/\b(19|20)\d{2}(\s*[-–]\s*(19|20)\d{2})?\b/g, ' ')
		.trim()
	const firstPart = cleaned
		.split(/\s[|\-–]\s|[|;,(]/)
		.map((part) => part.trim())
		.find((part) => part.length > 0)
	const label = truncateAtWord(firstPart ?? entry.attribution, SOURCE_LABEL_MAX_LENGTH)
	return label.length > 0 ? label : entry.id
}

function truncateAtWord(text: string, maxLength: number): string {
	const trimmed = text.trim()
	if (trimmed.length <= maxLength) return trimmed
	const cut = trimmed.slice(0, maxLength)
	const lastSpace = cut.lastIndexOf(' ')
	return (lastSpace > 0 ? cut.slice(0, lastSpace) : cut).trim()
}
