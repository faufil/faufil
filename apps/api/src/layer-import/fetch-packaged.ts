import { join } from 'node:path'
import { LayerImportError, type LayerImportUrlSource } from '@faufil/domain'

import type { GdalLayerInfo } from './gdal'
import type { FetchedSource } from './source'
import type { SafeFetcher } from './ssrf'
import { geoPackageMemberOf, zipMemberNames } from './zip-members'

// A GeoPackage or a zip by address (layer catalog entries), downloaded
// whole. A zip holding a GeoPackage is read through it, any other as a
// shapefile. `layer` picks one layer of a file holding several.
export async function fetchPackagedSource(
	fetcher: SafeFetcher,
	source: LayerImportUrlSource,
	directory: string,
	limits: { maxBytes: number; timeoutMs: number },
): Promise<FetchedSource> {
	const layer = source.layer
	if (source.format === 'geopackage') {
		// GDAL 3.13 reads no object from a GeoPackage whose name does not end in .gpkg.
		const path = join(directory, 'source.gpkg')
		const result = await fetcher.toFile({ url: source.url }, path, limits)
		return { path, format: 'geopackage', sizeBytes: result.bytes, layer }
	}
	const path = join(directory, 'source.zip')
	const result = await fetcher.toFile({ url: source.url }, path, limits)
	const member = geoPackageMemberOf(await zipMemberNames(path))
	return member
		? { path: `/vsizip/${path}/${member}`, format: 'geopackage', sizeBytes: result.bytes, layer }
		: { path, format: 'shapefile', sizeBytes: result.bytes, layer }
}

// A source naming its layer is read for that layer alone, which must exist.
export function onlyLayer(infos: GdalLayerInfo[], wanted: string | undefined): GdalLayerInfo[] {
	if (!wanted) return infos
	const found = infos.filter((info) => info.name === wanted)
	if (found.length === 0) {
		throw new LayerImportError('unknown-layer', `La couche « ${wanted} » est absente de la source.`)
	}
	return found
}
