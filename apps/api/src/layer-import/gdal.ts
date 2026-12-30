import { execFile } from 'node:child_process'
import { stat } from 'node:fs/promises'
import { LayerImportError } from '@faufil/domain'

import { inputArgs, selectArgs } from './gdal-input'

// /§3 — GDAL as sub-processes (`ogrinfo`, `ogr2ogr`). Arguments
// go as an array, not through a shell, and every call has a hard
// deadline after which the process is killed.

export const INSPECT_TIMEOUT_MS = 60_000
export const CONVERT_TIMEOUT_MS = 10 * 60_000

export interface GdalLayerInfo {
	name: string
	featureCount: number
	// null = a table without geometry.
	hasGeometry: boolean
	crs: { name: string; epsg: number | null } | null
	fields: string[]
}

interface RunOptions {
	timeoutMs: number
}

// Environment given to GDAL: no inherited secrets, and short network timeouts for
// the one place GDAL may still open a connection by itself (none today, since
// every remote source is downloaded by the guarded fetcher first).
function gdalEnv(): NodeJS.ProcessEnv {
	return {
		PATH: process.env.PATH,
		LANG: 'C.UTF-8',
		GDAL_HTTP_TIMEOUT: '20',
		GDAL_DISABLE_READDIR_ON_OPEN: 'EMPTY_DIR',
		// Drivers that open connections of their own: nothing here may reach the network except
		// through the guarded fetcher, whatever a downloaded file's content makes GDAL sniff.
		OGR_SKIP:
			'WFS,OAPIF,ODBC,PGeo,PG,MySQL,MSSQLSpatial,CouchDB,Elasticsearch,Carto,AmigoCloud,Cloudant,CSW,PLSCENES,NGW,GFT,MongoDBv3,HANA,Arrow,Parquet',
		GDAL_SKIP:
			'WMS,WMTS,WCS,HTTP,DAAS,EEDAI,PLSCENES,Rasterlite,PostGISRaster,OGCAPI,STACIT,STACTA',
		CPL_VSIL_CURL_ALLOWED_EXTENSIONS: '.none',
		OGR_GEOJSON_MAX_OBJ_SIZE: '0',
	}
}

export function runGdal(
	command: 'ogrinfo' | 'ogr2ogr',
	args: string[],
	options: RunOptions,
): Promise<string> {
	return new Promise((resolve, reject) => {
		execFile(
			command,
			args,
			{
				timeout: options.timeoutMs,
				killSignal: 'SIGKILL',
				maxBuffer: 64 * 1024 * 1024,
				env: gdalEnv(),
			},
			(error, stdout, stderr) => {
				if (!error) return resolve(stdout)
				const failure = error as NodeJS.ErrnoException & { killed?: boolean }
				if (failure.code === 'ENOENT') {
					return reject(
						new LayerImportError('unreadable', 'GDAL n’est pas installé sur ce serveur.'),
					)
				}
				if (failure.killed) {
					return reject(
						new LayerImportError('timeout', 'La lecture de la source a dépassé le délai.'),
					)
				}
				reject(new LayerImportError('unreadable', firstLine(stderr) || 'Source illisible.'))
			},
		)
	})
}

function firstLine(text: string): string {
	return (
		text
			.split('\n')
			.map((line) => line.trim())
			.find((line) => line !== '')
			?.slice(0, 300) ?? ''
	)
}

interface OgrInfoJson {
	layers?: Array<{
		name?: string
		featureCount?: number
		fields?: Array<{ name?: string }>
		geometryFields?: Array<{
			coordinateSystem?: {
				projjson?: { name?: string; id?: { authority?: string; code?: number } }
			}
		}>
	}>
}

export async function inspectSource(format: string, path: string): Promise<GdalLayerInfo[]> {
	const out = await runGdal('ogrinfo', ['-json', '-so', '-al', ...inputArgs(format, path)], {
		timeoutMs: INSPECT_TIMEOUT_MS,
	})
	let parsed: OgrInfoJson
	try {
		parsed = JSON.parse(out) as OgrInfoJson
	} catch {
		throw new LayerImportError('unreadable', 'Source illisible.')
	}
	return (parsed.layers ?? []).flatMap((layer) => {
		if (!layer.name) return []
		const geometry = layer.geometryFields?.[0]
		const projjson = geometry?.coordinateSystem?.projjson
		const crs = projjson
			? {
					name: projjson.name ?? 'inconnu',
					epsg: projjson.id?.authority === 'EPSG' ? (projjson.id.code ?? null) : null,
				}
			: null
		return [
			{
				name: layer.name,
				featureCount: layer.featureCount ?? 0,
				hasGeometry: geometry !== undefined,
				crs,
				fields: (layer.fields ?? []).flatMap((field) => (field.name ? [field.name] : [])),
			},
		]
	})
}

// A layer name is passed as a positional argument: one that looks like an option
// would be read as one.
function assertSafeLayerName(name: string) {
	if (name.startsWith('-')) throw new LayerImportError('unreadable', 'Nom de couche refusé.')
}

export interface Perimeter {
	west: number
	south: number
	east: number
	north: number
}

function spatialFilterArgs(perimeter: Perimeter | null): string[] {
	if (!perimeter) return []
	return [
		'-spat',
		String(perimeter.west),
		String(perimeter.south),
		String(perimeter.east),
		String(perimeter.north),
		'-spat_srs',
		'EPSG:4326',
	]
}

// One layer as a GeoJSON file in WGS84 (lon, lat), horizontal coordinates only.
export async function convertLayerToGeoJson(
	format: string,
	path: string,
	layerName: string,
	destination: string,
	perimeter: Perimeter | null = null,
): Promise<void> {
	assertSafeLayerName(layerName)
	await runGdal(
		'ogr2ogr',
		[
			'-f',
			'GeoJSON',
			destination,
			...inputArgs(format, path),
			layerName,
			...selectArgs(format),
			'-t_srs',
			'EPSG:4326',
			'-dim',
			'XY',
			'-skipfailures',
			'-lco',
			'RFC7946=YES',
			'-lco',
			'COORDINATE_PRECISION=7',
			...spatialFilterArgs(perimeter),
		],
		{ timeoutMs: CONVERT_TIMEOUT_MS },
	)
	// `-skipfailures` lets GDAL exit 0 after an error that left the file empty.
	const written = await stat(destination).catch(() => null)
	if (!written?.size) {
		throw new LayerImportError('unreadable', 'GDAL n’a pas pu convertir la source.')
	}
}

// The given layers as one PMTiles archive (GDAL ≥ 3.8; reprojected to Web
// Mercator by the driver).
export async function convertToPmtiles(
	format: string,
	path: string,
	layerNames: string[],
	destination: string,
	perimeter: Perimeter | null = null,
): Promise<void> {
	for (const name of layerNames) assertSafeLayerName(name)
	await runGdal(
		'ogr2ogr',
		[
			'-f',
			'PMTiles',
			destination,
			...inputArgs(format, path),
			...layerNames,
			...selectArgs(format),
			'-dim',
			'XY',
			'-skipfailures',
			'-dsco',
			'MINZOOM=0',
			'-dsco',
			'MAXZOOM=14',
			...spatialFilterArgs(perimeter),
		],
		{ timeoutMs: CONVERT_TIMEOUT_MS },
	)
}
