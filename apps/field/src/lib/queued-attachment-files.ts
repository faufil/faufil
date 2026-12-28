// The phone side of the attachment lane: the copies waiting in the app's own storage,
// and their upload. The documents directory, not the cache: the system never empties it, so a
// photo taken in airplane mode is still there after a restart. The copy goes once the message
// is sent, dismissed, or the account signs out.
import {
	DocumentDirectoryPath,
	exists,
	mkdir,
	moveFile,
	unlink,
	uploadFiles,
} from '@dr.pogodin/react-native-fs'

import { getAuthToken } from './auth-client'
import { QueuedFileMissingError, type UploadAnswer } from './message-attachment-lane'
import type { AttachmentLaneEntry, QueuedAttachment, QueuedFileView } from './queued-attachment'
import type { ServerProfile } from './server-profile'

// Read on every call, never stored: iOS gives the container a new path on each app update.
function root(): string {
	return `${DocumentDirectoryPath}/message-outbox`
}

export function queuedFilePath(file: Pick<QueuedAttachment, 'fileName'>): string {
	return `${root()}/${file.fileName}`
}

export function toQueuedFileView(file: QueuedAttachment): QueuedFileView {
	return {
		id: file.id,
		uri: `file://${queuedFilePath(file)}`,
		mimeType: file.mimeType,
		name: file.name,
	}
}

function withoutScheme(uri: string): string {
	return decodeURI(uri.replace(/^file:\/\//, ''))
}

async function unlinkIfPresent(path: string): Promise<void> {
	try {
		await unlink(path)
	} catch {
		// Nothing kept there.
	}
}

// Moves a picked file (the picker's own temporary copy) to where it waits for the network.
// Returns the name the entry keeps, never the absolute path.
export async function stageQueuedFile(sourceUri: string, id: string, extension: string) {
	await mkdir(root())
	const fileName = `${id}.${extension}`
	await moveFile(withoutScheme(sourceUri), queuedFilePath({ fileName }))
	return fileName
}

export async function deleteQueuedFiles(
	files: ReadonlyArray<Pick<QueuedAttachment, 'fileName'>>,
): Promise<void> {
	await Promise.all(files.map((file) => unlinkIfPresent(queuedFilePath(file))))
}

// Sign-out and the local wipe.
export function deleteAllQueuedFiles(): Promise<void> {
	return unlinkIfPresent(root())
}

interface HttpFailure {
	result?: { statusCode: number; body: string }
}

// Streams the file from disk (a 10 MB PDF never goes through JavaScript memory). The library
// rejects on an HTTP error too, with the answer attached: that one is a refusal, not a
// missing network. A copy gone from the disk is neither: no retry will bring it back.
export async function uploadQueuedFile(
	profile: ServerProfile,
	entry: AttachmentLaneEntry,
	file: QueuedAttachment,
	onProgress: (sentBytes: number) => void,
): Promise<UploadAnswer> {
	const filepath = queuedFilePath(file)
	if (!(await exists(filepath))) throw new QueuedFileMissingError(file.id)
	const token = getAuthToken()
	const fields: Record<string, string> = {
		id: file.id,
		operationId: entry.operationId,
		targetType: entry.targetType,
	}
	if (entry.targetOrganizationId) fields.targetOrganizationId = entry.targetOrganizationId
	if (entry.targetTeamId) fields.targetTeamId = entry.targetTeamId
	if (entry.targetAssetId) fields.targetAssetId = entry.targetAssetId
	const { promise } = uploadFiles({
		toUrl: `${profile.apiUrl}/api/message-attachments`,
		files: [{ name: 'file', filename: file.name, filepath, filetype: file.mimeType }],
		headers: {
			Origin: profile.requestOrigin,
			...(token ? { Authorization: `Bearer ${token}` } : {}),
		},
		fields,
		progress: (event) => onProgress(event.totalBytesSent),
	})
	try {
		const result = await promise
		return { status: result.statusCode, body: result.body }
	} catch (error) {
		const answer = (error as HttpFailure).result
		if (answer) return { status: answer.statusCode, body: answer.body }
		throw error
	}
}
