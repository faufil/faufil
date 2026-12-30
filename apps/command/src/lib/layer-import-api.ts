// The App PC side of apps/api's `/api/layer-import` routes.
// Plain fetches, not tRPC: a file is binary and the answers carry typed
// failures. The codes mirror `LayerImportErrorCode` in packages/domain.
import {
	type GeoJsonFeatureCollection,
	type LayerImportErrorCode,
	type LayerImportInspection,
	type LayerImportSummary,
	type LayerImportUrlSource,
	layerImportErrorCodeSchema,
} from '@faufil/domain'

import { API_URL } from './runtime-config'

export type LayerImportApiErrorCode =
	| LayerImportErrorCode
	| 'unauthorized'
	| 'forbidden'
	| 'unknown'

export class LayerImportApiError extends Error {
	constructor(
		readonly code: LayerImportApiErrorCode,
		message = '',
		readonly validCount?: number,
		readonly invalidCount?: number,
		// `storage-limit`: the room left and what the layer would take.
		readonly storage?: { remainingBytes: number; requestedBytes: number },
	) {
		super(message || code)
		this.name = 'LayerImportApiError'
	}
}

const KNOWN_CODES = layerImportErrorCodeSchema.options

export interface LayerImportStage extends LayerImportSummary {
	stageId: string
}

export type LayerImportCommitResult =
	| { kind: 'features'; layerId: string; created: number; skipped: number }
	| { kind: 'linked'; layerId: string; status: 'running' }

async function failure(response: Response): Promise<LayerImportApiError> {
	if (response.status === 401) return new LayerImportApiError('unauthorized')
	if (response.status === 403) return new LayerImportApiError('forbidden')
	const body = (await response.json().catch(() => null)) as {
		error?: string
		message?: string
		validCount?: number
		invalidCount?: number
		remainingBytes?: number
		requestedBytes?: number
	} | null
	const code = KNOWN_CODES.find((known) => known === body?.error)
	if (!code && response.status === 413) return new LayerImportApiError('too-large')
	const { remainingBytes = 0, requestedBytes = 0 } = body ?? {}
	return new LayerImportApiError(
		code ?? 'unknown',
		body?.message,
		body?.validCount,
		body?.invalidCount,
		code === 'storage-limit' ? { remainingBytes, requestedBytes } : undefined,
	)
}

async function send<T>(path: string, init: RequestInit): Promise<T> {
	let response: Response
	try {
		response = await fetch(`${API_URL}/api/layer-import${path}`, {
			...init,
			credentials: 'include',
		})
	} catch {
		throw new LayerImportApiError('unknown')
	}
	if (!response.ok) throw await failure(response)
	return (await response.json()) as T
}

function json(body: unknown): RequestInit {
	return {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body),
	}
}

// The route answers `{ stageId, summary }`; the wizard reads both as one flat stage.
async function sendForStage(init: RequestInit): Promise<LayerImportStage> {
	const { stageId, summary } = await send<{ stageId: string; summary: LayerImportSummary }>(
		'/summary',
		init,
	)
	return { ...summary, stageId }
}

export function summarizeFile(operationId: string, file: File): Promise<LayerImportStage> {
	const form = new FormData()
	form.set('operationId', operationId)
	form.set('file', file)
	return sendForStage({ method: 'POST', body: form })
}

export function summarizeUrl(
	operationId: string,
	source: LayerImportUrlSource,
): Promise<LayerImportStage> {
	return sendForStage(json({ operationId, source }))
}

// What an address says about itself: its format, and the layers of a WFS.
export function inspectAddress(operationId: string, url: string): Promise<LayerImportInspection> {
	return send('/inspect', json({ operationId, url }))
}

export function commitImport(input: {
	operationId: string
	stageId: string
	perimeterOnly: boolean
	name: string
	parentLayerId: string | null
}): Promise<LayerImportCommitResult> {
	return send('/commit', json(input))
}

// The objects of a reading in WGS84, for a POI and Zones lot; the reading stays.
export function stageFeatures(input: {
	operationId: string
	stageId: string
	perimeterOnly: boolean
}): Promise<GeoJsonFeatureCollection> {
	return send('/features', json(input))
}

// Runs the conversion of a Calque lié again, from its address, or from a file
// dropped again for a link that came from a file.
export function refreshLink(operationId: string, layerId: string, file?: File): Promise<unknown> {
	if (!file) return send('/refresh', json({ operationId, layerId }))
	const form = new FormData()
	form.set('operationId', operationId)
	form.set('layerId', layerId)
	form.set('file', file)
	return send('/refresh', { method: 'POST', body: form })
}

export function layerLinkFileUrl(layerId: string): string {
	return `${API_URL}/api/layer-import/files/${layerId}`
}
