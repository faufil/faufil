// The phone's copy of a Message's files. Every file is downloaded once into its
// own directory (`<root>/<id>/`), then read from there: an image or a PDF already opened
// opens again without network. The session goes in a header, never in the URL, and no
// URL or header is ever logged. A removal or a sign-out deletes the copy
// (message-attachment-files.ts).

export type AttachmentVariant = 'thumbnail' | 'main'

export interface CacheFs {
	exists: (path: string) => Promise<boolean>
	mkdir: (path: string) => Promise<void>
	moveFile: (from: string, to: string) => Promise<void>
	unlink: (path: string) => Promise<void>
	// Resolves with the HTTP status; rejects when no answer came back (no network).
	download: (url: string, toFile: string, headers: Record<string, string>) => Promise<number>
}

export interface AttachmentCacheDeps {
	fs: CacheFs
	root: string
	apiUrl: () => string
	headers: () => Record<string, string>
}

// Why a file could not be shown: no network, or the server no longer serves it (removed,
// or out of this account's reach since).
export class AttachmentUnavailable extends Error {
	constructor(readonly reason: 'offline' | 'gone') {
		super(`attachment unavailable: ${reason}`)
	}
}

export interface AttachmentFileRef {
	id: string
	mimeType: string
	name: string | null
}

export interface AttachmentCache {
	// The local `file://` URI, downloading first when the phone has no copy yet.
	ensure: (attachment: AttachmentFileRef, variant: AttachmentVariant) => Promise<string>
}

const UNSAFE_NAME_CHARS = '/\\:*?"<>|'

// What the PDF viewer shows as title, and what Android hands the reader app: the real
// name, minus anything a path could trip on.
export function localFileName(attachment: AttachmentFileRef, variant: AttachmentVariant): string {
	if (attachment.mimeType !== 'application/pdf') return `${variant}.webp`
	const base = Array.from(attachment.name ?? 'document')
		.map((char) => (char.charCodeAt(0) < 32 || UNSAFE_NAME_CHARS.includes(char) ? '_' : char))
		.join('')
		.trim()
	const name = base.length > 0 ? base.slice(0, 120) : 'document'
	return name.toLowerCase().endsWith('.pdf') ? name : `${name}.pdf`
}

async function ignoreMissing(promise: Promise<void>): Promise<void> {
	try {
		await promise
	} catch {
		// Nothing to delete is the outcome wanted.
	}
}

export function createAttachmentCache(deps: AttachmentCacheDeps): AttachmentCache {
	const { fs, root } = deps
	const inFlight = new Map<string, Promise<string>>()

	async function download(attachment: AttachmentFileRef, variant: AttachmentVariant) {
		const directory = `${root}/${attachment.id}`
		const path = `${directory}/${localFileName(attachment, variant)}`
		if (await fs.exists(path)) return `file://${path}`
		await fs.mkdir(directory)
		const partial = `${path}.part`
		const suffix = variant === 'thumbnail' ? '/thumbnail' : ''
		const url = `${deps.apiUrl()}/api/message-attachments/${attachment.id}${suffix}`
		let status: number
		try {
			status = await fs.download(url, partial, deps.headers())
		} catch {
			await ignoreMissing(fs.unlink(partial))
			throw new AttachmentUnavailable('offline')
		}
		if (status !== 200) {
			await ignoreMissing(fs.unlink(partial))
			throw new AttachmentUnavailable('gone')
		}
		await fs.moveFile(partial, path)
		return `file://${path}`
	}

	return {
		ensure(attachment, variant) {
			const key = `${attachment.id}/${variant}`
			const pending = inFlight.get(key)
			if (pending) return pending
			const promise = download(attachment, variant).finally(() => inFlight.delete(key))
			inFlight.set(key, promise)
			return promise
		},
	}
}
