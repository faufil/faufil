// What an uploaded Image calée becomes on disk: the same
// PNG or JPEG, turned upright, without its EXIF (a phone photo carries GPS
// tags), never resized below what the map can draw.

import { mkdir, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { and, db, eq, inArray, mapLayers } from '@faufil/db'
import {
	type LayerImageErrorCode,
	MAX_LAYER_IMAGE_INPUT_PIXELS,
	MAX_LAYER_IMAGE_SIDE_PX,
	serverConfig,
	sniffAttachmentType,
} from '@faufil/domain'
import sharp from 'sharp'

export function layerImagesDir(uploadsDir = serverConfig().uploadsDir): string {
	return join(resolve(uploadsDir), 'layer-images')
}

export interface ProcessedLayerImage {
	data: Buffer
	extension: 'png' | 'jpg'
	width: number
	height: number
}

// Reads the header first: a file that isn't a PNG or a JPEG, or that would
// decode into too many pixels, is refused before any decoding. Its first bytes
// are checked before sharp opens it: sharp would also read an SVG.
export async function processLayerImage(
	input: Uint8Array,
): Promise<ProcessedLayerImage | LayerImageErrorCode> {
	const actualType = sniffAttachmentType(input)
	if (actualType !== 'image/png' && actualType !== 'image/jpeg') return 'not-an-image'
	let format: string | undefined
	let pixels: number
	try {
		const meta = await sharp(input).metadata()
		format = meta.format
		pixels = (meta.width ?? 0) * (meta.height ?? 0)
	} catch {
		return 'not-an-image'
	}
	if ((format !== 'png' && format !== 'jpeg') || pixels === 0) return 'not-an-image'
	if (pixels > MAX_LAYER_IMAGE_INPUT_PIXELS) return 'too-many-pixels'

	// Without `.withMetadata()`, sharp writes no EXIF, ICC aside.
	const pipeline = sharp(input, { limitInputPixels: MAX_LAYER_IMAGE_INPUT_PIXELS })
		.rotate()
		.resize(MAX_LAYER_IMAGE_SIDE_PX, MAX_LAYER_IMAGE_SIDE_PX, {
			fit: 'inside',
			withoutEnlargement: true,
		})
	try {
		const encoded = format === 'png' ? pipeline.png() : pipeline.jpeg({ quality: 90 })
		const { data, info } = await encoded.toBuffer({ resolveWithObject: true })
		return {
			data,
			extension: format === 'png' ? 'png' : 'jpg',
			width: info.width,
			height: info.height,
		}
	} catch {
		// A header that reads but a body that doesn't decode: a truncated or forged file.
		return 'not-an-image'
	}
}

// Written beside its final name and swapped in once complete, so a crash
// never leaves half a file under a name a row points at.
export async function storeLayerImage(
	dir: string,
	sourceId: string,
	image: ProcessedLayerImage,
): Promise<string> {
	await mkdir(dir, { recursive: true })
	const fileRef = `${sourceId}.${image.extension}`
	const partial = join(dir, `${fileRef}.${crypto.randomUUID()}.tmp`)
	await writeFile(partial, image.data)
	await rename(partial, join(dir, fileRef))
	return fileRef
}

export const LAYER_IMAGE_CLEANUP_INTERVAL_MS = 60 * 60 * 1000
// A file written less than an hour ago may belong to an upload still in progress.
const MIN_FILE_AGE_MS = 60 * 60 * 1000

async function oldFileNames(dir: string, now: Date): Promise<string[]> {
	let names: string[]
	try {
		names = await readdir(dir)
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
		throw error
	}
	const old: string[] = []
	for (const name of names) {
		const info = await stat(join(dir, name)).catch(() => null)
		if (info?.isFile() && now.getTime() - info.mtimeMs >= MIN_FILE_AGE_MS) old.push(name)
	}
	return old
}

// One pass: deletes every file no Image calée points at any more (its Calque
// or its Operation was deleted, which cascades on the row only). Never throws.
export async function cleanUpLayerImages(
	options: { uploadsDir?: string; now?: Date } = {},
): Promise<{ deleted: number }> {
	const dir = layerImagesDir(options.uploadsDir)
	let deleted = 0
	try {
		const names = await oldFileNames(dir, options.now ?? new Date())
		if (names.length === 0) return { deleted }
		const kept = await db
			.select({ fileRef: mapLayers.imageFileRef })
			.from(mapLayers)
			.where(and(eq(mapLayers.kind, 'image'), inArray(mapLayers.imageFileRef, names)))
		const keep = new Set(kept.map((row) => row.fileRef))
		for (const name of names) {
			if (keep.has(name)) continue
			await rm(join(dir, name), { force: true })
			deleted++
		}
	} catch (error) {
		console.error('[layer-image-cleanup] pass failed', error)
	}
	return { deleted }
}

export function startLayerImageCleanup(): () => void {
	void cleanUpLayerImages()
	const timer = setInterval(() => void cleanUpLayerImages(), LAYER_IMAGE_CLEANUP_INTERVAL_MS)
	timer.unref()
	return () => clearInterval(timer)
}
