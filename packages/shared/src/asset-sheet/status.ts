import {
	and,
	assetStatusDefinitions,
	assets,
	db,
	eq,
	inArray,
	logEntries,
	poiAssignments,
	sql,
} from '@faufil/db'
import {
	AUTO_STATUS_CODES,
	type AssetSheetStatus,
	type AssetSheetStatusSegment,
	type AssetStatusChange,
	type AutoStatusCode,
	buildStatusSegments,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { entryTime } from '../routers/log-entry'

// A Moyen's statuses through time: the Journal's `ASSET_STATUS_CHANGED`, plus the
// automatic passes of the Dépêches (poi-assignment-routing.ts), which the Journal does not hold.

export interface StatusDefinition {
	id: string
	code: string | null
	label: string | null
}

// Closed by `poiAssignment.unassign` (or at arrival). A Dépêche replaced by another one
// (`assign`, a temporary POI, a Tournée moving on) only gets `endedAt`: not a cancellation,
// and no automatic `available`. The table is named in full: drizzle leaves a column
// unqualified in a query without a join, where it would read `entry.id`.
export const unassignedInJournal = sql<boolean>`exists (
	select 1 from log_entries entry
	where entry.target_type = 'poiAssignment' and entry.target_id = poi_assignments.id
		and entry.code = 'POI_ASSIGNMENT_UNASSIGNED'
)`

export async function loadStatusDefinitions(operationId: string): Promise<StatusDefinition[]> {
	return db
		.select({
			id: assetStatusDefinitions.id,
			code: assetStatusDefinitions.code,
			label: assetStatusDefinitions.label,
		})
		.from(assetStatusDefinitions)
		.where(eq(assetStatusDefinitions.operationId, operationId))
}

function fromDefinition(definition: StatusDefinition): AssetSheetStatus {
	return { statusId: definition.id, code: definition.code, label: definition.label }
}

// The entry keeps the status's `code`; a custom status (no code) only its label, written
// as `${targetLabel} → ${label}.` (asset-update-journal.ts, asset.ts, alert.ts).
export function journalStatus(
	entry: { newStatusCode: string | null; content: string; targetLabel: string | null },
	definitions: ReadonlyArray<StatusDefinition>,
): AssetSheetStatus | null {
	if (entry.newStatusCode) {
		const definition = definitions.find((candidate) => candidate.code === entry.newStatusCode)
		return definition
			? fromDefinition(definition)
			: { statusId: null, code: entry.newStatusCode, label: null }
	}
	const prefix = `${entry.targetLabel ?? ''} → `
	if (!entry.content.startsWith(prefix)) return null
	const label = entry.content
		.slice(prefix.length)
		.replace(/ \(.*\)\.$/, '')
		.replace(/\.$/, '')
	const definition = definitions.find(
		(candidate) => candidate.code === null && candidate.label === label,
	)
	return definition ? fromDefinition(definition) : { statusId: null, code: null, label }
}

async function loadChanges(
	operationId: string,
	assetId: string,
	definitions: ReadonlyArray<StatusDefinition>,
): Promise<{ initial: AssetSheetStatus | null; changes: AssetStatusChange[] }> {
	const [entries, dispatches] = await Promise.all([
		db
			.select({
				code: logEntries.code,
				newStatusCode: logEntries.newStatusCode,
				content: logEntries.content,
				targetLabel: logEntries.targetLabel,
				at: sql<Date>`${entryTime}`.mapWith(logEntries.createdAt),
			})
			.from(logEntries)
			.where(
				and(
					eq(logEntries.operationId, operationId),
					eq(logEntries.targetType, 'asset'),
					eq(logEntries.targetId, assetId),
					inArray(logEntries.code, ['ASSET_STATUS_CHANGED', 'ASSET_CREATED']),
				),
			),
		db
			.select({
				startedAt: poiAssignments.startedAt,
				arrivedAt: poiAssignments.arrivedAt,
				endedAt: poiAssignments.endedAt,
				unassigned: unassignedInJournal,
			})
			.from(poiAssignments)
			.where(and(eq(poiAssignments.operationId, operationId), eq(poiAssignments.assetId, assetId))),
	])

	// `asset.create` writes the first status's code on `ASSET_CREATED`.
	const created = entries.find((entry) => entry.code === 'ASSET_CREATED' && entry.newStatusCode)
	const initial = created ? journalStatus(created, definitions) : null
	const changes: AssetStatusChange[] = []
	for (const entry of entries) {
		if (entry.code !== 'ASSET_STATUS_CHANGED') continue
		const status = journalStatus(entry, definitions)
		if (status) changes.push({ at: entry.at, kind: 'set', status })
	}
	for (const dispatch of dispatches) {
		changes.push({ at: dispatch.startedAt, kind: 'auto', code: 'en_route' })
		if (dispatch.arrivedAt) changes.push({ at: dispatch.arrivedAt, kind: 'auto', code: 'active' })
		else if (dispatch.endedAt && dispatch.unassigned) {
			changes.push({ at: dispatch.endedAt, kind: 'auto', code: 'available' })
		}
	}
	return { initial, changes }
}

export async function readStatusSegments(params: {
	operationId: string
	assetId: string
	since: Date
	until: Date
	now: Date
}): Promise<AssetSheetStatusSegment[]> {
	const [asset] = await db
		.select({ createdAt: assets.createdAt, statusId: assets.statusId })
		.from(assets)
		.where(and(eq(assets.id, params.assetId), eq(assets.operationId, params.operationId)))
	if (!asset) throw new TRPCError({ code: 'NOT_FOUND' })
	const definitions = await loadStatusDefinitions(params.operationId)
	const current = definitions.find((definition) => definition.id === asset.statusId)
	if (!current) throw new TRPCError({ code: 'NOT_FOUND' })

	const autoStatuses = new Map<AutoStatusCode, AssetSheetStatus>()
	for (const code of AUTO_STATUS_CODES) {
		const definition = definitions.find((candidate) => candidate.code === code)
		if (definition) autoStatuses.set(code, fromDefinition(definition))
	}
	const { initial, changes } = await loadChanges(params.operationId, params.assetId, definitions)
	return buildStatusSegments({
		createdAt: asset.createdAt,
		initial,
		changes,
		autoStatuses,
		current: fromDefinition(current),
		since: params.since,
		until: params.until,
		now: params.now,
	})
}
