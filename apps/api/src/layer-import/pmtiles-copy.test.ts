import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { constants, brotliCompressSync, gzipSync } from 'node:zlib'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { checkPmtiles } from './pmtiles-copy'

// A PMTiles v3 of vector tiles that is only a header and its JSON metadata.
function pmtiles(metadata: Buffer, compression: 2 | 3): Buffer {
	const header = Buffer.alloc(127)
	header.write('PMTiles', 0, 'latin1')
	header.writeUInt8(3, 7)
	header.writeBigUInt64LE(127n, 24)
	header.writeBigUInt64LE(BigInt(metadata.byteLength), 32)
	header.writeUInt8(compression, 97)
	header.writeUInt8(1, 99)
	return Buffer.concat([header, metadata])
}

function compress(json: string, compression: 2 | 3): Buffer {
	return compression === 2
		? gzipSync(json, { level: 9 })
		: brotliCompressSync(json, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } })
}

// The metadata of a few hundred compressed kilobytes must not expand without limit.
describe('checkPmtiles', () => {
	let dir = ''
	beforeAll(async () => {
		dir = await mkdtemp(join(tmpdir(), 'navis-pmtiles-'))
	})
	afterAll(async () => {
		await rm(dir, { recursive: true, force: true })
	})

	async function check(padding: number, compression: 2 | 3) {
		const json = JSON.stringify({ vector_layers: [{ id: 'a' }], pad: ' '.repeat(padding) })
		const path = join(dir, `m-${padding}-${compression}.pmtiles`)
		await writeFile(path, pmtiles(compress(json, compression), compression))
		return checkPmtiles(path, 'a')
	}

	it.each([2, 3] as const)('reads metadata under 16 MB (compression %i)', async (compression) => {
		await expect(check(1000, compression)).resolves.toMatchObject({ layerNames: ['a'] })
	})

	it.each([2, 3] as const)(
		'refuses metadata over 16 MB once decompressed (compression %i)',
		async (compression) => {
			await expect(check(17 * 1024 * 1024, compression)).rejects.toMatchObject({
				code: 'unreadable',
			})
		},
	)
})
