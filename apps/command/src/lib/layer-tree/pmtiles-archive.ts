import { PMTiles, Protocol, type RangeResponse, type Source } from 'pmtiles'

import { layerLinkFileUrl } from '@/lib/layer-import-api'

// A Calque lié is one PMTiles file on the server, read by
// the map with HTTP Range requests. The route checks the session cookie, so the
// bytes are fetched with credentials (the stock fetch source of `pmtiles` cannot).
export class CredentialedSource implements Source {
	constructor(private readonly url: string) {}
	getKey() {
		return this.url
	}
	async getBytes(
		offset: number,
		length: number,
		signal?: AbortSignal,
		etag?: string,
	): Promise<RangeResponse> {
		const response = await fetch(this.url, {
			signal,
			credentials: 'include',
			headers: {
				Range: `bytes=${offset}-${offset + length - 1}`,
				...(etag ? { 'If-Match': etag } : {}),
			},
		})
		if (response.status >= 400) throw new Error(`PMTiles ${response.status}`)
		return {
			data: await response.arrayBuffer(),
			etag: response.headers.get('ETag') ?? undefined,
			cacheControl: response.headers.get('Cache-Control') ?? undefined,
		}
	}
}

export const pmtilesProtocol = new Protocol()
let protocolReady: Promise<void> | null = null

// maplibre-gl is loaded on the first Calque lié, not with this module: it needs a
// browser (Web Workers), which the unit tests that import the map files do not have.
export function ensurePmtilesProtocol(): Promise<void> {
	protocolReady ??= import('maplibre-gl').then(({ addProtocol }) => {
		addProtocol('pmtiles', pmtilesProtocol.tile)
	})
	return protocolReady
}

// The URL changes with the last refresh, so a refreshed file is read again.
export function linkedFileUrl(link: {
	layerId: string
	refreshedAt: string | null
	createdAt: string
}): string {
	return `${layerLinkFileUrl(link.layerId)}?v=${encodeURIComponent(link.refreshedAt ?? link.createdAt)}`
}

// The JSON metadata of a Calque lié (`vector_layers`, and the `tilestats` GDAL
// writes: attribute types, values, min and max).
export function readLinkedMetadata(url: string): Promise<unknown> {
	return new PMTiles(new CredentialedSource(url)).getMetadata()
}
