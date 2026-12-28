import { promisify } from 'node:util'
import { brotliDecompress, gunzip } from 'node:zlib'

// The internal compression codes of a PMTiles v3 header.
const COMPRESSION_NONE = 1
const COMPRESSION_GZIP = 2
const COMPRESSION_BROTLI = 3
// Read and decompressed: a few compressed kilobytes can expand to gigabytes.
export const MAX_METADATA_BYTES = 16 * 1024 * 1024

const gunzipAsync = promisify(gunzip)
const brotliAsync = promisify(brotliDecompress)

// Off the event loop, and rejected past MAX_METADATA_BYTES of output or for a
// compression we do not read.
export async function decompressMetadata(raw: Buffer, compression: number): Promise<Buffer> {
	if (compression === COMPRESSION_NONE) return raw
	if (compression === COMPRESSION_GZIP) {
		return gunzipAsync(raw, { maxOutputLength: MAX_METADATA_BYTES })
	}
	if (compression === COMPRESSION_BROTLI) {
		return brotliAsync(raw, { maxOutputLength: MAX_METADATA_BYTES })
	}
	throw new Error(`PMTiles compression ${compression} is not read`)
}
