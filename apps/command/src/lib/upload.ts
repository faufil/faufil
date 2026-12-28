// Uploads an image to apps/api's local-disk file storage — a plain
// fetch, not tRPC (no binary story) or the Better Auth client (not an auth concern).
import { API_URL } from './runtime-config'

// Mirrors the stable error codes returned by apps/api/src/uploads.ts — kept in
// sync by hand (this endpoint isn't tRPC, so there's no shared Zod schema to
// derive it from). `UNKNOWN` covers network failures and anything the server
// didn't return a recognized code for.
const SERVER_ERROR_CODES = [
	'UNAUTHORIZED',
	'FILE_REQUIRED',
	'UNSUPPORTED_FILE_TYPE',
	'FILE_TOO_LARGE',
	'IMAGE_TOO_LARGE',
	'RATE_LIMITED',
] as const
export type UploadErrorCode = (typeof SERVER_ERROR_CODES)[number] | 'UNKNOWN'

export class UploadError extends Error {
	constructor(public code: UploadErrorCode) {
		super(code)
		this.name = 'UploadError'
	}
}

export async function uploadImage(file: File): Promise<string> {
	const formData = new FormData()
	formData.set('file', file)

	const response = await fetch(`${API_URL}/api/uploads`, {
		method: 'POST',
		credentials: 'include',
		body: formData,
	})
	if (!response.ok) {
		const body = (await response.json().catch(() => null)) as { error?: string } | null
		const code = SERVER_ERROR_CODES.find((c) => c === body?.error) ?? 'UNKNOWN'
		throw new UploadError(code)
	}
	const { url } = (await response.json()) as { url: string }
	return url
}
