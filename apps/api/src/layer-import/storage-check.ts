import type { db } from '@faufil/db'
import {
	LayerImportError,
	type NumberStepsSummary,
	type StorageRefusal,
	layerFeatureStorageBytes,
} from '@faufil/domain'
import { StorageLimitError, storageRefusalFor, withStorageReservation } from '@faufil/shared'

import type { ImportedObject } from './insert-objects'
import type { LinkStore } from './link-store'

// What a layer import asks of the trial's storage, at each of its steps: the
// source once read, the Objets before they are written, the PMTiles once converted.

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

// « 6,9 Mo », the 1024-based megabytes of the App PC, for the message kept on a failed link.
function megabytes(bytes: number): string {
	return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`
}

function storageLimitError(refusal: StorageRefusal): LayerImportError {
	return new LayerImportError(
		'storage-limit',
		`Ce calque prend ${megabytes(refusal.requestedBytes)}. Il reste ${megabytes(refusal.remainingBytes)}.`,
		{ remainingBytes: refusal.remainingBytes, requestedBytes: refusal.requestedBytes },
	)
}

// A source that already weighs more than the room left goes no further. `requestedBytes` is
// net of what the layer already takes when it is a refresh.
export async function assertImportFits(operationId: string, requestedBytes: number) {
	const refusal = await storageRefusalFor(operationId, requestedBytes)
	if (refusal) throw storageLimitError(refusal)
}

function asImportError(error: unknown): unknown {
	return error instanceof StorageLimitError ? storageLimitError(error) : error
}

// Objets de calque: their geometry and attributes, reserved in the transaction that writes them.
export async function writeObjectsWithinLimit<T>(
	operationId: string,
	objects: ImportedObject[],
	write: (tx: DbTransaction) => Promise<T>,
): Promise<T> {
	const bytes = objects.reduce((sum, object) => sum + layerFeatureStorageBytes(object), 0)
	try {
		return await withStorageReservation(operationId, bytes, write)
	} catch (error) {
		throw asImportError(error)
	}
}

// A converted PMTiles becomes the served file only if it fits, net of the version it replaces
// (still served meanwhile). Refused: the new file leaves the disk and the link keeps the old one.
export async function markLinkReadyWithinLimit(
	store: LinkStore,
	input: {
		operationId: string
		layerId: string
		written: { fileRef: string; sizeBytes: number }
		featureCount: number
		numberSteps: NumberStepsSummary | null
		// Bytes of the version being replaced; 0 for a new link.
		previousBytes: number
	},
) {
	let recorded = false
	try {
		await store.markReady(
			input.layerId,
			{ ...input.written, featureCount: input.featureCount, numberSteps: input.numberSteps },
			async (write) => {
				await withStorageReservation(
					input.operationId,
					input.written.sizeBytes - input.previousBytes,
					write,
				)
				recorded = true
			},
		)
	} catch (error) {
		// Once the row points at the new file, it is the one served: never drop it.
		if (!recorded) await store.discardFile(input.written.fileRef)
		throw asImportError(error)
	}
}
