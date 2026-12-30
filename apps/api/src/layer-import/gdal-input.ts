// How each source format is handed to GDAL.

// The GDAL input driver to force per format, so a hostile file can't make GDAL
// pick another driver (a VRT inside a zip, a GML that fetches schemas...).
export const GDAL_INPUT_DRIVER: Record<string, string> = {
	geojson: 'GeoJSON',
	kml: 'KML',
	gpx: 'GPX',
	geopackage: 'GPKG',
	shapefile: 'ESRI Shapefile',
	overpass: 'OSM',
	gml: 'GML',
	vrt: 'OGR_VRT',
}

// The extension an upload is saved under, where it is not the format's name. GDAL 3.13
// reads no object from a GeoPackage whose file does not end in `.gpkg` (3.8 and 3.10 do).
export const UPLOAD_EXTENSION: Record<string, string> = {
	geopackage: 'gpkg',
	shapefile: 'zip',
}

// A GML must not fetch its `xsi:schemaLocation` schema outside the guarded fetcher.
export function inputArgs(format: string, path: string): string[] {
	const driver = GDAL_INPUT_DRIVER[format]
	const source = format === 'shapefile' ? `/vsizip/${path}` : path
	const options = format === 'gml' ? ['-oo', 'DOWNLOAD_SCHEMA=NO'] : []
	return driver ? ['-if', driver, ...options, source] : [...options, source]
}

// The attributes a conversion keeps, when not all of them. A GPX keeps the name and the
// description of each object: its times of passage tell when someone went out, and the
// Calque is seen by the whole Operation.
export function selectArgs(format: string): string[] {
	return format === 'gpx' ? ['-select', 'name,desc'] : []
}
