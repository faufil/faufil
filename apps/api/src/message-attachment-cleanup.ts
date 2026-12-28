// "Removal": once an hour, the api process deletes from disk every Message file
// whose row is gone or removed, and drops uploads never sent after 24 hours. It runs here because
// this process mounts the uploads volume; the retention sweep's CronJob does not.
//
// Only `UPLOADS_DIR/message-attachments` is read: logos, avatars and layers live elsewhere and are
// never touched.

import { readdir, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { attachmentIdsToKeep, dropUnsentAttachments } from '@faufil/shared'

import { attachmentsDir } from './message-attachment-files'

export const ATTACHMENT_CLEANUP_INTERVAL_MS = 60 * 60 * 1000
// A file written less than an hour ago may belong to an upload still in progress.
const MIN_FILE_AGE_MS = 60 * 60 * 1000
// `<id>`, `<id>-thumbnail`, and their staged `<…>.<uuid>.tmp` forms.
const FILE_NAME =
	/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(-thumbnail)?(\..+\.tmp)?$/

type Log = (message: string, error?: unknown) => void

interface OldFile {
	name: string
	id: string | null
	staged: boolean
}

async function oldFiles(dir: string, now: Date, log: Log): Promise<OldFile[]> {
	let names: string[]
	try {
		names = await readdir(dir)
	} catch (error) {
		// No attachment ever uploaded on this instance: nothing to clean.
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
		throw error
	}
	const files: OldFile[] = []
	for (const name of names) {
		try {
			const info = await stat(join(dir, name))
			if (!info.isFile() || now.getTime() - info.mtimeMs < MIN_FILE_AGE_MS) continue
		} catch (error) {
			log(`[attachment-cleanup] cannot read ${name}`, error)
			continue
		}
		const match = FILE_NAME.exec(name)
		files.push({ name, id: match?.[1] ?? null, staged: Boolean(match?.[3]) })
	}
	return files
}

// One pass. Never throws: a disk or database error is logged and the next pass tries again.
export async function cleanUpMessageAttachments(
	options: { uploadsDir?: string; now?: Date; log?: Log } = {},
): Promise<{ deleted: number }> {
	const dir = attachmentsDir(options.uploadsDir)
	const now = options.now ?? new Date()
	const log = options.log ?? ((message, error) => console.error(message, error))
	let deleted = 0
	try {
		await dropUnsentAttachments(now)
		const files = await oldFiles(dir, now, log)
		const ids = [...new Set(files.flatMap((file) => (file.id ? [file.id] : [])))]
		const keep = await attachmentIdsToKeep(ids)
		for (const file of files) {
			// A staged file left by a crash, or anything Faufil did not write: never served, gone.
			if (file.id && !file.staged && keep.has(file.id)) continue
			try {
				await rm(join(dir, file.name), { force: true })
				deleted++
			} catch (error) {
				log(`[attachment-cleanup] cannot delete ${file.name}`, error)
			}
		}
	} catch (error) {
		log('[attachment-cleanup] pass failed', error)
	}
	return { deleted }
}

export function startMessageAttachmentCleanup(): () => void {
	void cleanUpMessageAttachments()
	const timer = setInterval(() => void cleanUpMessageAttachments(), ATTACHMENT_CLEANUP_INTERVAL_MS)
	timer.unref()
	return () => clearInterval(timer)
}
