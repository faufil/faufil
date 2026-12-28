// « Storage usage and trial limit » — the one calculation of the space an
// Organisation uses, and the guard every new file or layer goes through. Server-only.
//
// Counted, per Operation then summed over the Organisation that owns it:
// - files: Message attachments not removed (thumbnail included in `size`), envois not yet
//   joined to a Message included;
// - layers: Calques liés (their PMTiles), Images calées, and Objets de calque (geometry and
//   attributes as stored text).
// Logos and avatars are not counted. Nothing here is a cache: removing a file or deleting a
// Calque frees its space on the next read.
import { db, eq, operations, sql } from '@faufil/db'
import { type StorageRefusal, storageLimitFor, storageRefusal } from '@faufil/domain'

import { getOrganizationTier } from './operation-planned-end'
import { type OperationStorageUsage, operationStorageRows } from './storage-usage-rows'

export type { OperationStorageUsage }

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0]
type DbOrTransaction = typeof db | DbTransaction

export interface OrganizationStorageUsage {
	photosBytes: number
	pdfBytes: number
	filesBytes: number
	layersBytes: number
	totalBytes: number
	// null = no limit (`FREE`, `PAID`).
	limitBytes: number | null
	operations: OperationStorageUsage[]
}

export async function organizationStorageUsage(
	organizationId: string,
	executor: DbOrTransaction = db,
): Promise<OrganizationStorageUsage> {
	const perOperation = await operationStorageRows(organizationId, executor)
	const sumOf = (key: 'photosBytes' | 'pdfBytes' | 'layersBytes') =>
		perOperation.reduce((sum, row) => sum + row[key], 0)
	const photosBytes = sumOf('photosBytes')
	const pdfBytes = sumOf('pdfBytes')
	const filesBytes = photosBytes + pdfBytes
	const layersBytes = sumOf('layersBytes')
	return {
		photosBytes,
		pdfBytes,
		filesBytes,
		layersBytes,
		totalBytes: filesBytes + layersBytes,
		limitBytes: storageLimitFor(await getOrganizationTier(organizationId)),
		operations: perOperation,
	}
}

export class StorageLimitError extends Error {
	readonly remainingBytes: number
	readonly requestedBytes: number
	constructor(refusal: StorageRefusal) {
		super(
			`storage limit reached: ${refusal.requestedBytes} bytes asked, ${refusal.remainingBytes} left`,
		)
		this.name = 'StorageLimitError'
		this.remainingBytes = refusal.remainingBytes
		this.requestedBytes = refusal.requestedBytes
	}
}

async function owningOrganizationOf(operationId: string, executor: DbOrTransaction) {
	const [row] = await executor
		.select({ organizationId: operations.owningOrganizationId })
		.from(operations)
		.where(eq(operations.id, operationId))
	return row?.organizationId ?? null
}

// The refusal `requestedBytes` would meet in this Operation now, without reserving anything:
// the early check of a layer import, before its conversion.
export async function storageRefusalFor(
	operationId: string,
	requestedBytes: number,
): Promise<StorageRefusal | null> {
	const organizationId = await owningOrganizationOf(operationId, db)
	if (!organizationId) return null
	const usage = await organizationStorageUsage(organizationId)
	return storageRefusal({
		limitBytes: usage.limitBytes,
		usedBytes: usage.totalBytes,
		requestedBytes,
	})
}

// Runs `write` (which records the new bytes) only if they fit, in one transaction holding a
// lock on the owning Organisation: two uploads at the same time are counted one after the
// other, never both against the same room. Throws `StorageLimitError` otherwise, before
// `write` runs. An Organisation without a limit takes no lock.
export async function withStorageReservation<T>(
	operationId: string,
	requestedBytes: number,
	write: (tx: DbTransaction) => Promise<T>,
): Promise<T> {
	return db.transaction(async (tx) => {
		const organizationId = await owningOrganizationOf(operationId, tx)
		const tier = organizationId ? await getOrganizationTier(organizationId) : null
		if (organizationId && storageLimitFor(tier) !== null) {
			await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`storage:${organizationId}`}))`)
			const usage = await organizationStorageUsage(organizationId, tx)
			const refusal = storageRefusal({
				limitBytes: usage.limitBytes,
				usedBytes: usage.totalBytes,
				requestedBytes,
			})
			if (refusal) throw new StorageLimitError(refusal)
		}
		return write(tx)
	})
}
