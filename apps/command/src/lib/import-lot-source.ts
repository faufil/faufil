import type { ImportFormat } from '@faufil/domain'

// How a POI and Zones lot names where it came from: the file name, or the host of the
// address alone, never the whole address, which can carry a key. The server hands over
// GeoJSON whatever it read, so only a KML file keeps `kml`.
export function lotProvenance(
	file: File | null,
	address: string | null,
): { sourceFilename: string; format: ImportFormat } {
	if (file)
		return { sourceFilename: file.name, format: /\.kml$/i.test(file.name) ? 'kml' : 'geojson' }
	let host = ''
	try {
		host = new URL(address ?? '').hostname
	} catch {}
	return { sourceFilename: host || 'source', format: 'geojson' }
}
