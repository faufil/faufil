// The per-Operation part of the storage calculation (`organizationStorageUsage`):
// one row per Operation the Organisation owns, oldest first. Attachments split by type: an
// `image/*` file is a photo, anything else a PDF (the only other type `MESSAGE_ATTACHMENT_ACCEPTED_TYPES` lets in).
// Server-only.
import { type db, sql } from '@faufil/db'

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0]
type DbOrTransaction = typeof db | DbTransaction

// `filesBytes` = `photosBytes` + `pdfBytes` (the Consommation page shows the two apart).
export interface OperationStorageUsage {
	operationId: string
	photosBytes: number
	pdfBytes: number
	filesBytes: number
	layersBytes: number
}

// One statement for both scopes, so an Organisation's own page and the instance directory
// can never disagree on a total: one Organisation's Operations, or every owned one.
const usageQuery = (organizationId: string | null) => sql`
	select o.id as "operationId", o.owning_organization_id as "organizationId",
		coalesce((
			select sum(a.size) from message_attachments a
			where a.operation_id = o.id and a.removed_at is null and a.mime_type like 'image/%'
		), 0)::bigint as "photosBytes",
		coalesce((
			select sum(a.size) from message_attachments a
			where a.operation_id = o.id and a.removed_at is null and a.mime_type not like 'image/%'
		), 0)::bigint as "pdfBytes",
		(
			coalesce((select sum(l.size_bytes) from layer_links l where l.operation_id = o.id), 0)
			+ coalesce((
				select sum(m.image_size_bytes) from map_layers m
				where m.operation_id = o.id and m.kind = 'image'
			), 0)
			+ coalesce((
				select sum(octet_length(f.geometry::text) + octet_length(f.properties::text))
				from layer_features f where f.operation_id = o.id
			), 0)
		)::bigint as "layersBytes"
	from operations o
	where ${organizationId === null ? sql`o.owning_organization_id is not null` : sql`o.owning_organization_id = ${organizationId}`}
	order by o.created_at
`

type UsageRow = {
	operationId: string
	organizationId: string
	photosBytes: string
	pdfBytes: string
	layersBytes: string
}

function toOperationUsage(row: UsageRow): OperationStorageUsage {
	const photosBytes = Number(row.photosBytes)
	const pdfBytes = Number(row.pdfBytes)
	return {
		operationId: row.operationId,
		photosBytes,
		pdfBytes,
		filesBytes: photosBytes + pdfBytes,
		layersBytes: Number(row.layersBytes),
	}
}

// The bytes every Organisation owns, keyed by Organisation id, in one statement whatever
// the number of Organisations. An Organisation without Operations is absent (0 bytes).
export async function storageBytesByOrganization(
	executor: DbOrTransaction,
): Promise<Map<string, number>> {
	const result = await executor.execute<UsageRow>(usageQuery(null))
	const totals = new Map<string, number>()
	for (const row of result.rows) {
		const usage = toOperationUsage(row)
		totals.set(
			row.organizationId,
			(totals.get(row.organizationId) ?? 0) + usage.filesBytes + usage.layersBytes,
		)
	}
	return totals
}

export async function operationStorageRows(
	organizationId: string,
	executor: DbOrTransaction,
): Promise<OperationStorageUsage[]> {
	const result = await executor.execute<UsageRow>(usageQuery(organizationId))
	return result.rows.map(toOperationUsage)
}
