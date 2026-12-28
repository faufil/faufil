// The Consommation page of an Organisation: what it stores, in total and per Operation it
// owns. Numbers only, never a person's or a file's name. The bytes come from the one storage
// calculation (`organizationStorageUsage`); the counts from one statement that
// groups each table once by Operation, whatever the number of Operations.
//
// Not counted: removed files, archived Moyens, POI and Zones, and the service account of a
// public link. An Operation shared with this Organisation counts for its owner, not here.
import { db, sql } from '@faufil/db'
import type { OperationStatus, OperationType } from '@faufil/domain'

import { organizationStorageUsage } from './storage-usage'

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0]
type DbOrTransaction = typeof db | DbTransaction

export interface ConsumptionCounts {
	assets: number
	pois: number
	zones: number
	messages: number
	photos: number
	pdfs: number
	layers: number
}

export interface ConsumptionBytes {
	photosBytes: number
	pdfBytes: number
	layersBytes: number
	totalBytes: number
}

export interface OperationConsumption extends ConsumptionCounts, ConsumptionBytes {
	operationId: string
	name: string
	status: OperationStatus
	type: OperationType
	participants: number
}

export interface OrganizationConsumption {
	// Sums of the rows. No participant total: one person can be in several Operations.
	totals: ConsumptionCounts & ConsumptionBytes
	operationCount: number
	// Distinct people across the Operations.
	peopleCount: number
	// null = no limit (`FREE`, `PAID`).
	limitBytes: number | null
	// Heaviest first.
	operations: OperationConsumption[]
}

const countsQuery = (organizationId: string) => sql`
	with owned as (
		select id, name, status, type from operations where owning_organization_id = ${organizationId}
	),
	people as (
		select m.operation_id, m.user_id from operation_members m
		join owned o on o.id = m.operation_id
		where not exists (select 1 from operation_public_links p where p.service_user_id = m.user_id)
	),
	participant_counts as (select operation_id, count(*) as n from people group by operation_id),
	asset_counts as (
		select a.operation_id, count(*) as n from assets a join owned o on o.id = a.operation_id
		where a.archived_at is null group by a.operation_id
	),
	poi_counts as (
		select p.operation_id, count(*) as n from points_of_interest p
		join owned o on o.id = p.operation_id
		where p.archived_at is null group by p.operation_id
	),
	zone_counts as (
		select z.operation_id, count(*) as n from zones z join owned o on o.id = z.operation_id
		where z.archived_at is null group by z.operation_id
	),
	message_counts as (
		select m.operation_id, count(*) as n from messages m join owned o on o.id = m.operation_id
		group by m.operation_id
	),
	file_counts as (
		select f.operation_id,
			count(*) filter (where f.mime_type like 'image/%') as photos,
			count(*) filter (where f.mime_type not like 'image/%') as pdfs
		from message_attachments f join owned o on o.id = f.operation_id
		where f.removed_at is null group by f.operation_id
	),
	layer_counts as (
		select l.operation_id, count(*) as n from layers l join owned o on o.id = l.operation_id
		group by l.operation_id
	),
	image_counts as (
		select i.operation_id, count(*) as n from map_layers i join owned o on o.id = i.operation_id
		where i.kind = 'image' group by i.operation_id
	)
	select o.id as "operationId", o.name, o.status, o.type,
		coalesce(pc.n, 0)::int as participants,
		coalesce(ac.n, 0)::int as assets,
		coalesce(poc.n, 0)::int as pois,
		coalesce(zc.n, 0)::int as zones,
		coalesce(mc.n, 0)::int as messages,
		coalesce(fc.photos, 0)::int as photos,
		coalesce(fc.pdfs, 0)::int as pdfs,
		(coalesce(lc.n, 0) + coalesce(ic.n, 0))::int as layers,
		(select count(distinct user_id) from people)::int as "peopleCount"
	from owned o
	left join participant_counts pc on pc.operation_id = o.id
	left join asset_counts ac on ac.operation_id = o.id
	left join poi_counts poc on poc.operation_id = o.id
	left join zone_counts zc on zc.operation_id = o.id
	left join message_counts mc on mc.operation_id = o.id
	left join file_counts fc on fc.operation_id = o.id
	left join layer_counts lc on lc.operation_id = o.id
	left join image_counts ic on ic.operation_id = o.id
`

type CountsRow = Omit<OperationConsumption, keyof ConsumptionBytes> & { peopleCount: number }

const COUNT_KEYS = ['assets', 'pois', 'zones', 'messages', 'photos', 'pdfs', 'layers'] as const
const BYTE_KEYS = ['photosBytes', 'pdfBytes', 'layersBytes', 'totalBytes'] as const

export async function organizationConsumption(
	organizationId: string,
	executor: DbOrTransaction = db,
): Promise<OrganizationConsumption> {
	const [counts, usage] = await Promise.all([
		executor.execute<CountsRow>(countsQuery(organizationId)),
		organizationStorageUsage(organizationId, executor),
	])
	const bytesByOperation = new Map(usage.operations.map((row) => [row.operationId, row]))
	const operations: OperationConsumption[] = counts.rows
		.map(({ peopleCount: _, ...row }) => {
			const bytes = bytesByOperation.get(row.operationId)
			const photosBytes = bytes?.photosBytes ?? 0
			const pdfBytes = bytes?.pdfBytes ?? 0
			const layersBytes = bytes?.layersBytes ?? 0
			return {
				...row,
				photosBytes,
				pdfBytes,
				layersBytes,
				totalBytes: photosBytes + pdfBytes + layersBytes,
			}
		})
		.sort((a, b) => b.totalBytes - a.totalBytes || a.name.localeCompare(b.name))

	const totals = {} as OrganizationConsumption['totals']
	for (const key of [...COUNT_KEYS, ...BYTE_KEYS]) {
		totals[key] = operations.reduce((sum, row) => sum + row[key], 0)
	}

	return {
		totals,
		operationCount: operations.length,
		peopleCount: counts.rows[0]?.peopleCount ?? 0,
		limitBytes: usage.limitBytes,
		operations,
	}
}
