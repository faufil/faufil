// apps/api's `/api/message-attachments`: upload first, under an id the
// client picks, then `message.send` joins the ids. XMLHttpRequest rather than fetch: only it
// reports upload progress.
import { API_URL } from './runtime-config'

export class AttachmentUploadError extends Error {
	constructor(public code: string) {
		super(code)
		this.name = 'AttachmentUploadError'
	}
}

export interface AttachmentUpload {
	id: string
	file: File
	operationId: string
	target: Record<string, string | null | undefined>
}

export function uploadMessageAttachment(
	upload: AttachmentUpload,
	options: { signal: AbortSignal; onProgress: (loadedBytes: number) => void },
): Promise<void> {
	const form = new FormData()
	form.set('id', upload.id)
	form.set('operationId', upload.operationId)
	for (const [key, value] of Object.entries(upload.target)) if (value) form.set(key, value)
	form.set('file', upload.file)

	return new Promise((resolve, reject) => {
		const request = new XMLHttpRequest()
		request.open('POST', `${API_URL}/api/message-attachments`)
		request.withCredentials = true
		request.upload.onprogress = (event) => options.onProgress(event.loaded)
		request.onload = () => {
			if (request.status >= 200 && request.status < 300) return resolve()
			let code = 'UNKNOWN'
			try {
				code = (JSON.parse(request.responseText) as { error?: string }).error ?? code
			} catch {}
			reject(new AttachmentUploadError(code))
		}
		request.onerror = () => reject(new AttachmentUploadError('NETWORK'))
		request.onabort = () => reject(new DOMException('Aborted', 'AbortError'))
		if (options.signal.aborted) return reject(new DOMException('Aborted', 'AbortError'))
		options.signal.addEventListener('abort', () => request.abort(), { once: true })
		request.send(form)
	})
}

export function messageAttachmentUrl(id: string, variant: 'main' | 'thumbnail'): string {
	const base = `${API_URL}/api/message-attachments/${id}`
	return variant === 'thumbnail' ? `${base}/thumbnail` : base
}
