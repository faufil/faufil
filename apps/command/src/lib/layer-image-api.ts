// The App PC side of apps/api's `/api/layer-images` routes.
// Plain fetches with the session cookie: the upload is binary, and the map's
// own image loader would not send the cookie to the API's origin.
import {
	type CreateLayerImageFields,
	LAYER_IMAGE_ERROR,
	type LayerImageErrorCode,
	MAX_LAYER_IMAGE_BYTES,
} from '@faufil/domain'

import { API_URL } from './runtime-config'

export type LayerImageApiErrorCode = LayerImageErrorCode | 'forbidden' | 'unknown'

export class LayerImageApiError extends Error {
	constructor(readonly code: LayerImageApiErrorCode) {
		super(code)
		this.name = 'LayerImageApiError'
	}
}

// Checked before the upload so a big file fails at once, not after 20 MB sent.
// Some drops carry no MIME type: the extension decides then, the server checks the bytes.
export function isAcceptedLayerImage(file: File): LayerImageApiErrorCode | null {
	if (file.size > MAX_LAYER_IMAGE_BYTES) return 'too-large'
	if (file.type)
		return file.type === 'image/png' || file.type === 'image/jpeg' ? null : 'not-an-image'
	return /\.(png|jpe?g)$/i.test(file.name) ? null : 'not-an-image'
}

export async function uploadLayerImage(
	fields: CreateLayerImageFields,
	file: File,
): Promise<{ id: string }> {
	const form = new FormData()
	form.set('operationId', fields.operationId)
	form.set('name', fields.name)
	form.set('parentLayerId', fields.parentLayerId ?? '')
	form.set('corners', JSON.stringify(fields.corners))
	form.set('opacity', String(fields.opacity))
	form.set('file', file)
	let response: Response
	try {
		response = await fetch(`${API_URL}/api/layer-images`, {
			method: 'POST',
			body: form,
			credentials: 'include',
		})
	} catch {
		throw new LayerImageApiError('unknown')
	}
	if (response.ok) return (await response.json()) as { id: string }
	if (response.status === 403) throw new LayerImageApiError('forbidden')
	const body = (await response.json().catch(() => null)) as { error?: string } | null
	const code = LAYER_IMAGE_ERROR.find((known) => known === body?.error)
	throw new LayerImageApiError(code ?? (response.status === 413 ? 'too-large' : 'unknown'))
}

export async function fetchLayerImage(sourceId: string, signal?: AbortSignal): Promise<Blob> {
	const response = await fetch(`${API_URL}/api/layer-images/files/${sourceId}`, {
		credentials: 'include',
		signal,
	})
	if (!response.ok) throw new LayerImageApiError('unknown')
	return response.blob()
}
