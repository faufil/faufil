// Once an hour, the api process deletes the avatars and logos nobody names any
// more: a replaced photo, a deleted account or Organization, an upload never saved. Only the
// `<uuid>.webp` files at the root of `UPLOADS_DIR` are read, never a sub-folder (Message
// attachments, layer images). A file younger than 24 hours may be an upload about to be saved.
//
// When in doubt the file stays: every text column that could hold an upload address is read, and
// a file named under any host (an older API address) is kept. If a read fails, nothing goes.

import { readdir, rm, stat } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import {
	authOrganizations,
	db,
	isNotNull,
	layerLinks,
	mapLayerTemplates,
	mapLayers,
	organizations,
	users,
} from '@faufil/db'
import { serverConfig, uploadFileNameIn } from '@faufil/domain'

export const PROFILE_IMAGE_CLEANUP_INTERVAL_MS = 60 * 60 * 1000
const MIN_FILE_AGE_MS = 24 * 60 * 60 * 1000
const FILE_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/

type Log = (message: string, error?: unknown) => void

// Every upload file a column names today.
export async function referencedUploadFiles(): Promise<Set<string>> {
	const columns = [
		db.select({ value: users.image }).from(users).where(isNotNull(users.image)),
		db
			.select({ value: organizations.logoUrl })
			.from(organizations)
			.where(isNotNull(organizations.logoUrl)),
		db
			.select({ value: authOrganizations.logo })
			.from(authOrganizations)
			.where(isNotNull(authOrganizations.logo)),
		db
			.select({ value: mapLayerTemplates.legendUrl })
			.from(mapLayerTemplates)
			.where(isNotNull(mapLayerTemplates.legendUrl)),
		db.select({ value: mapLayers.legendUrl }).from(mapLayers).where(isNotNull(mapLayers.legendUrl)),
		db
			.select({ value: layerLinks.sourceUrl })
			.from(layerLinks)
			.where(isNotNull(layerLinks.sourceUrl)),
	]
	const rows = (await Promise.all(columns)).flat()
	return new Set(rows.flatMap(({ value }) => uploadFileNameIn(value) ?? []))
}

async function oldRootFiles(dir: string, now: Date, log: Log): Promise<string[]> {
	let names: string[]
	try {
		names = await readdir(dir)
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
		throw error
	}
	const old: string[] = []
	for (const name of names.filter((candidate) => FILE_NAME.test(candidate))) {
		try {
			const info = await stat(join(dir, name))
			if (info.isFile() && now.getTime() - info.mtimeMs >= MIN_FILE_AGE_MS) old.push(name)
		} catch (error) {
			log(`[profile-image-cleanup] cannot read ${name}`, error)
		}
	}
	return old
}

// One pass. Never throws: an error is logged and the next pass tries again.
export async function cleanUpProfileImages(
	options: {
		uploadsDir?: string
		now?: Date
		log?: Log
		loadReferences?: () => Promise<Set<string>>
	} = {},
): Promise<{ deleted: number }> {
	const dir = resolve(options.uploadsDir ?? serverConfig().uploadsDir)
	const now = options.now ?? new Date()
	const log = options.log ?? ((message, error) => console.error(message, error))
	let deleted = 0
	try {
		const files = await oldRootFiles(dir, now, log)
		if (files.length === 0) return { deleted }
		const keep = await (options.loadReferences ?? referencedUploadFiles)()
		for (const name of files.filter((file) => !keep.has(file))) {
			try {
				await rm(join(dir, name), { force: true })
				deleted++
			} catch (error) {
				log(`[profile-image-cleanup] cannot delete ${name}`, error)
			}
		}
	} catch (error) {
		log('[profile-image-cleanup] pass failed', error)
	}
	return { deleted }
}

export function startProfileImageCleanup(): () => void {
	void cleanUpProfileImages()
	const timer = setInterval(() => void cleanUpProfileImages(), PROFILE_IMAGE_CLEANUP_INTERVAL_MS)
	timer.unref()
	return () => clearInterval(timer)
}
