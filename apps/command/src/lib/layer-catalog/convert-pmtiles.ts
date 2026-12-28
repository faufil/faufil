// A vector PMTiles of the catalog (the Arcep coverage, one file per
// operator): the server checks it holds the layer, then copies it as is into a
// Calque lié. Without a layer the map would not know what to draw.

import type { CatalogSourceEntry, ConversionResult } from './convert-types'
import { deriveSourceLabel } from './source-label'

export function convertPmtiles(entry: CatalogSourceEntry): ConversionResult {
	const url = entry.url
	if (!url.startsWith('https://') || !/\.pmtiles$/i.test(new URL(url).pathname)) {
		return { kind: 'unsupported', reason: 'pmtiles-not-https' }
	}
	if (!entry.layer) return { kind: 'unsupported', reason: 'pmtiles-no-layer' }
	return {
		kind: 'vector-source',
		draft: {
			sourceLabel: deriveSourceLabel(entry),
			attribution: entry.attribution,
			source: { format: 'pmtiles', url, layer: entry.layer },
		},
	}
}
