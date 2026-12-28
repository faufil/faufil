import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { and, db, eq, isNotNull, mapLayers } from '@faufil/db'

import { layerImagesDir } from './layer-image-files'

// An Image calée placed before `image_size_bytes` existed reads 0: its file's size,
// once, at startup, so the storage gauge counts it. A file gone from the disk stays at 0.
// Never throws.
export async function backfillLayerImageSizes(
	options: { uploadsDir?: string } = {},
): Promise<{ filled: number }> {
	const dir = layerImagesDir(options.uploadsDir)
	let filled = 0
	try {
		const rows = await db
			.select({ id: mapLayers.id, fileRef: mapLayers.imageFileRef })
			.from(mapLayers)
			.where(
				and(
					eq(mapLayers.kind, 'image'),
					eq(mapLayers.imageSizeBytes, 0),
					isNotNull(mapLayers.imageFileRef),
				),
			)
		for (const row of rows) {
			if (!row.fileRef) continue
			const info = await stat(join(dir, row.fileRef)).catch(() => null)
			if (!info?.isFile() || info.size === 0) continue
			await db.update(mapLayers).set({ imageSizeBytes: info.size }).where(eq(mapLayers.id, row.id))
			filled++
		}
	} catch (error) {
		console.error('[layer-image-sizes] backfill failed', error)
	}
	return { filled }
}
