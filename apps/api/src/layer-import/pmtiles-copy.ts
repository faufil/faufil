import { type FileHandle, open } from 'node:fs/promises'
import { join } from 'node:path'
import {
	LayerImportError,
	type LayerImportSummary,
	type LayerImportUrlSource,
} from '@faufil/domain'

import { MAX_METADATA_BYTES, decompressMetadata } from './pmtiles-metadata'
import type { FetchedSource } from './source'
import type { SafeFetcher } from './ssrf'

// A vector PMTiles by address (the Arcep coverage of the
// layer catalog) is already what the map reads for a Calque lié: it is
// downloaded through the guarded fetcher, its header checked, then copied as
// is. GDAL never opens it and nothing is recounted.

// The fixed v3 header: magic, version, then little-endian offsets and lengths.
const HEADER_BYTES = 127
const MAGIC = 'PMTiles'
const VERSION = 3
const TILE_TYPE_MVT = 1
// Byte positions in the header.
const AT = {
	version: 7,
	metadataOffset: 24,
	metadataLength: 32,
	internalCompression: 97,
	tileType: 99,
	// int32 degrees × 10⁷: west, south, east, north.
	bounds: [102, 106, 110, 114],
} as const
const METADATA_UNREADABLE = 'Les métadonnées de ce PMTiles ne sont pas lisibles.'

export interface PmtilesCheck {
	layerNames: string[]
	// West, south, east, north in WGS84, as the header announces them.
	extent: [number, number, number, number]
}

function unreadable(message: string): LayerImportError {
	return new LayerImportError('unreadable', message)
}

function vectorLayerIds(metadata: unknown): string[] {
	const layers = (metadata as { vector_layers?: unknown } | null)?.vector_layers
	if (!Array.isArray(layers)) return []
	return layers
		.map((layer) => (layer as { id?: unknown } | null)?.id)
		.filter((id): id is string => typeof id === 'string')
}

// The JSON metadata the header points to.
async function readMetadata(file: FileHandle, header: Buffer): Promise<unknown> {
	const offset = Number(header.readBigUInt64LE(AT.metadataOffset))
	const length = Number(header.readBigUInt64LE(AT.metadataLength))
	if (length === 0 || length > MAX_METADATA_BYTES) throw unreadable(METADATA_UNREADABLE)
	const raw = Buffer.alloc(length)
	await file.read(raw, 0, length, offset)
	try {
		const metadata = await decompressMetadata(raw, header.readUInt8(AT.internalCompression))
		return JSON.parse(metadata.toString('utf8'))
	} catch {
		// A compression we do not read, a corrupt block, metadata past the cap or invalid JSON.
		throw unreadable(METADATA_UNREADABLE)
	}
}

// A PMTiles v3 of vector tiles that holds `layer`, or `unreadable`.
export async function checkPmtiles(path: string, layer: string | undefined): Promise<PmtilesCheck> {
	const file = await open(path, 'r')
	try {
		const header = Buffer.alloc(HEADER_BYTES)
		const { bytesRead } = await file.read(header, 0, HEADER_BYTES, 0)
		if (bytesRead < HEADER_BYTES || header.toString('latin1', 0, MAGIC.length) !== MAGIC) {
			throw unreadable('Ce fichier n’est pas un PMTiles.')
		}
		if (header.readUInt8(AT.version) !== VERSION) {
			throw unreadable('Seuls les PMTiles version 3 sont lus.')
		}
		if (header.readUInt8(AT.tileType) !== TILE_TYPE_MVT) {
			throw unreadable('Ce PMTiles contient des images, pas des tuiles vectorielles.')
		}
		const layerNames = vectorLayerIds(await readMetadata(file, header))
		if (!layer || !layerNames.includes(layer)) {
			throw unreadable(`La couche « ${layer ?? ''} » est absente de ce PMTiles.`)
		}
		const [west, south, east, north] = AT.bounds.map((at) => header.readInt32LE(at) / 1e7)
		return { layerNames, extent: [west ?? 0, south ?? 0, east ?? 0, north ?? 0] }
	} finally {
		await file.close()
	}
}

export async function fetchPmtiles(
	fetcher: SafeFetcher,
	source: LayerImportUrlSource,
	directory: string,
	limits: { maxBytes: number; timeoutMs: number },
): Promise<FetchedSource> {
	const path = join(directory, 'source.pmtiles')
	const result = await fetcher.toFile({ url: source.url }, path, limits)
	return { path, format: 'pmtiles', sizeBytes: result.bytes, layer: source.layer }
}

// What the wizard shows for a copied file: its size and extent, no count.
export function pmtilesSummary(fetched: FetchedSource, check: PmtilesCheck): LayerImportSummary {
	return {
		format: 'pmtiles',
		featureCount: 0,
		byGeometry: { point: 0, line: 0, polygon: 0 },
		validCount: 0,
		invalidCount: 0,
		attributes: [],
		crs: { name: 'WGS 84 / Pseudo-Mercator', epsg: 3857 },
		extent: check.extent,
		inPerimeterCount: null,
		layerNames: check.layerNames,
		asLinkedLayer: true,
		sizeBytes: fetched.sizeBytes,
	}
}
