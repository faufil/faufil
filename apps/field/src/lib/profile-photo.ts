// Set or remove one's profile photo. Three steps, in this order: the file goes
// to `POST /api/uploads`, `updateUser({ image })` records its address, the session is
// read again so every avatar follows. Nothing is queued: without a network the person is
// told so and tries again, the old photo stays.
import type { PickedFile } from './composer-files'

export type PhotoChangeOutcome = { kind: 'saved' } | { kind: 'offline' } | { kind: 'failed' }

// The request got no answer (a thrown fetch, a timeout). Any other error, a refusal from
// the server included, is a failure: "Pas de réseau" only when it is true.
export class PhotoNetworkError extends Error {
	constructor(cause: unknown) {
		super(`profile photo: no answer (${String(cause)})`)
		this.name = 'PhotoNetworkError'
	}
}

export class PhotoRefusedError extends Error {
	constructor(readonly status: number) {
		super(`profile photo refused (${status})`)
		this.name = 'PhotoRefusedError'
	}
}

export interface ProfilePhotoDeps {
	isOnline: () => Promise<boolean>
	upload: (file: PickedFile) => Promise<string>
	// Throws PhotoNetworkError without an answer, PhotoRefusedError on a refusal.
	setImage: (image: string | null) => Promise<void>
	refreshSession: () => Promise<void>
}

async function change(
	deps: ProfilePhotoDeps,
	nextImage: () => Promise<string | null>,
): Promise<PhotoChangeOutcome> {
	if (!(await deps.isOnline())) return { kind: 'offline' }
	try {
		await deps.setImage(await nextImage())
	} catch (error) {
		return { kind: error instanceof PhotoNetworkError ? 'offline' : 'failed' }
	}
	// The photo is saved: a failed re-read only delays the new avatar until the next one.
	await deps.refreshSession().catch(() => undefined)
	return { kind: 'saved' }
}

export function saveProfilePhoto(
	deps: ProfilePhotoDeps,
	file: PickedFile,
): Promise<PhotoChangeOutcome> {
	return change(deps, () => deps.upload(file))
}

export function removeProfilePhoto(deps: ProfilePhotoDeps): Promise<PhotoChangeOutcome> {
	return change(deps, async () => null)
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

export interface UploadTarget {
	apiUrl: string
	requestOrigin: string
	token: string | null
}

// A plain fetch with a multipart body: React Native reads the file from its `uri`, the
// photo never passes through JavaScript memory.
export async function uploadProfilePhoto(
	fetchImpl: FetchLike,
	target: UploadTarget,
	file: PickedFile,
): Promise<string> {
	const body = new FormData()
	body.append('file', { uri: file.uri, name: file.name, type: file.mimeType } as unknown as Blob)
	const response = await fetchImpl(`${target.apiUrl}/api/uploads`, {
		method: 'POST',
		headers: {
			Origin: target.requestOrigin,
			...(target.token ? { Authorization: `Bearer ${target.token}` } : {}),
		},
		body,
	}).catch((error: unknown) => {
		throw new PhotoNetworkError(error)
	})
	if (!response.ok) throw new PhotoRefusedError(response.status)
	const answer = (await response.json()) as { url?: unknown }
	if (typeof answer.url !== 'string') throw new PhotoRefusedError(response.status)
	return answer.url
}
