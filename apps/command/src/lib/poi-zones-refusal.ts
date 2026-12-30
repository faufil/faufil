import { IMPORT_BATCH_MAX_FEATURES, type LayerImportSummary } from '@faufil/domain'

// Why the import wizard greys out « Des POI et des Zones » for a source, or null when the
// lot can take it: a PMTiles only goes into a Calque, lines make neither a POI nor a Zone,
// and a lot holds 2 000 objects at most.
export type PoiZonesRefusal = 'pmtiles' | 'lines-only' | 'too-many'

export function poiZonesRefusalOf(
	summary: LayerImportSummary,
	objectCount: number,
): PoiZonesRefusal | null {
	if (summary.format === 'pmtiles') return 'pmtiles'
	if (summary.byGeometry.point + summary.byGeometry.polygon === 0) return 'lines-only'
	return objectCount > IMPORT_BATCH_MAX_FEATURES ? 'too-many' : null
}
