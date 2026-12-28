// Wires the attachment cache to the phone's file system and the active server
// profile. The OS cache: the system may empty it, and the next tap downloads again.
import {
	CachesDirectoryPath,
	downloadFile,
	exists,
	mkdir,
	moveFile,
	unlink,
} from '@dr.pogodin/react-native-fs'
import { errorCodes, isErrorWithCode, viewDocument } from '@react-native-documents/viewer'
import { useMemo } from 'react'

import { getAuthToken } from './auth-client'
import {
	type AttachmentCache,
	type AttachmentFileRef,
	type CacheFs,
	createAttachmentCache,
} from './message-attachment-cache'
import { type OpenPdfOutcome, openPdfAttachment } from './open-pdf-attachment'
import { deleteAllQueuedFiles } from './queued-attachment-files'
import { type ServerProfile, useServerProfile } from './server-profile'

const ROOT = `${CachesDirectoryPath}/message-attachments`
// The same ceiling as every other request of this app (fetch-timeout.ts).
const TIMEOUT_MS = 15_000

const nativeFs: CacheFs = {
	exists,
	mkdir: (path) => mkdir(path),
	moveFile: (from, to) => moveFile(from, to),
	unlink,
	download: async (fromUrl, toFile, headers) => {
		const { promise } = downloadFile({
			fromUrl,
			toFile,
			headers,
			cacheable: false,
			connectionTimeout: TIMEOUT_MS,
			readTimeout: TIMEOUT_MS,
		})
		return (await promise).statusCode
	},
}

// One cache per server profile, shared by every bubble: two tiles asking for the same
// file wait on one download.
let shared: { key: string; cache: AttachmentCache } | null = null

function cacheFor(profile: ServerProfile): AttachmentCache {
	const key = `${profile.apiUrl} ${profile.requestOrigin}`
	if (shared?.key === key) return shared.cache
	const cache = createAttachmentCache({
		fs: nativeFs,
		root: ROOT,
		apiUrl: () => profile.apiUrl,
		headers: () => {
			const token = getAuthToken()
			return {
				Origin: profile.requestOrigin,
				...(token ? { Authorization: `Bearer ${token}` } : {}),
			}
		},
	})
	shared = { key, cache }
	return cache
}

export function useAttachmentCache(): AttachmentCache {
	const { profile } = useServerProfile()
	return useMemo(() => cacheFor(profile), [profile])
}

export function openPdf(
	cache: AttachmentCache,
	attachment: AttachmentFileRef,
): Promise<OpenPdfOutcome> {
	return openPdfAttachment(attachment, {
		ensure: (file) => cache.ensure(file, 'main'),
		view: (uri, title) =>
			viewDocument({
				uri,
				mimeType: 'application/pdf',
				headerTitle: title,
				grantPermissions: 'read',
			}),
		isNoReader: (error) =>
			isErrorWithCode(error) && error.code === errorCodes.UNABLE_TO_OPEN_FILE_TYPE,
	})
}

async function unlinkIfPresent(path: string): Promise<void> {
	try {
		await unlink(path)
	} catch {
		// Nothing kept there.
	}
}

// A removed file: its copy goes (both sizes).
export function deleteAttachmentFiles(id: string): Promise<void> {
	return unlinkIfPresent(`${ROOT}/${id}`)
}

export async function deleteAllAttachmentFiles(): Promise<void> {
	// Sign-out and the local wipe: no file of a Message stays, not even one still waiting.
	await Promise.all([unlinkIfPresent(ROOT), deleteAllQueuedFiles()])
}
