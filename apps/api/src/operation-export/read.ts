import {
	and,
	asc,
	assetPositionHistory,
	assetTypes,
	assets,
	assignments,
	db,
	eq,
	operationOrganizations,
	operations,
	organizations,
	sql,
	teams,
	users,
} from '@faufil/db'

// What the Operation's zip export reads. Everything but the positions is
// bounded by what the screen already shows; the positions come in batches.

export const ANONYMIZED = 'Anonymisé'

export interface ExportAsset {
	id: string
	// The name written in the zip: a Moyen temporaire carries its occupant's name, so
	// it becomes « Moyen temporaire n » without the names option.
	label: string
	type: string
	team: string | null
	organization: string
}

export interface ExportContext {
	operation: { id: string; name: string; anonymized: boolean }
	organizations: string[]
	assets: ExportAsset[]
	// The name of a person in the zip: their own, « Personne n », or « Anonymisé ».
	personLabel: (userId: string | null) => string
	withNames: boolean
}

export async function loadExportContext(
	operationId: string,
	withNames: boolean,
): Promise<ExportContext | null> {
	const [operation] = await db
		.select({
			id: operations.id,
			name: operations.name,
			anonymizedAt: operations.historyAnonymizedAt,
		})
		.from(operations)
		.where(eq(operations.id, operationId))
	if (!operation) return null
	const anonymized = operation.anonymizedAt !== null
	// Names appear only when asked for, and never once the History is anonymized.
	const names = withNames && !anonymized

	const [orgRows, assetRows, people] = await Promise.all([
		db
			.select({ name: organizations.name })
			.from(operationOrganizations)
			.innerJoin(organizations, eq(organizations.id, operationOrganizations.organizationId))
			.where(eq(operationOrganizations.operationId, operationId))
			.orderBy(asc(organizations.name)),
		db
			.select({
				id: assets.id,
				name: assets.name,
				temporary: assets.temporary,
				type: assetTypes.name,
				team: teams.name,
				organization: organizations.name,
			})
			.from(assets)
			.innerJoin(assetTypes, eq(assetTypes.id, assets.assetTypeId))
			.innerJoin(organizations, eq(organizations.id, assets.organizationId))
			.leftJoin(teams, eq(teams.id, assets.teamId))
			.where(eq(assets.operationId, operationId))
			.orderBy(asc(assets.createdAt), asc(assets.id)),
		// Every person who crewed a Moyen, numbered by their first Affectation.
		db
			.select({ userId: assignments.userId, name: users.name })
			.from(assignments)
			.innerJoin(users, eq(users.id, assignments.userId))
			.where(eq(assignments.operationId, operationId))
			.groupBy(assignments.userId, users.name)
			.orderBy(sql`min(${assignments.startedAt})`, asc(assignments.userId)),
	])

	let temporaryCount = 0
	const exportAssets = assetRows.map((row) => ({
		id: row.id,
		label: row.temporary && !names ? `Moyen temporaire ${++temporaryCount}` : row.name,
		type: row.type,
		team: row.team,
		organization: row.organization,
	}))
	// Sorted on what is written, so the order says nothing of a hidden name.
	exportAssets.sort((a, b) => a.label.localeCompare(b.label, 'fr') || a.id.localeCompare(b.id))
	const personName = new Map(
		people.map((row, index) => [row.userId, names ? row.name : `Personne ${index + 1}`]),
	)
	return {
		operation: { id: operation.id, name: operation.name, anonymized },
		organizations: orgRows.map((row) => row.name),
		assets: exportAssets,
		personLabel: (userId) =>
			userId && !anonymized ? (personName.get(userId) ?? ANONYMIZED) : ANONYMIZED,
		withNames: names,
	}
}

export interface HistoryRow {
	lat: number
	lon: number
	heading: number | null
	speed: number | null
	time: string
}

const HISTORY_BATCH = 5000

// The positions of one Moyen in time order, a batch at a time, with a cursor on
// `(captured_at, id)`.
export async function* assetHistory(
	operationId: string,
	assetId: string,
	batchSize = HISTORY_BATCH,
): AsyncGenerator<HistoryRow[]> {
	let after = null as { time: string; id: string } | null
	for (;;) {
		const rows = await db
			.select({
				id: assetPositionHistory.id,
				// Microseconds kept: the cursor must not read the same row again. No `Date`
				// per row either, a million of them is what fills the heap.
				time: sql<string>`to_char(${assetPositionHistory.capturedAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
				lat: assetPositionHistory.lat,
				lon: assetPositionHistory.lon,
				heading: assetPositionHistory.heading,
				speed: assetPositionHistory.speed,
			})
			.from(assetPositionHistory)
			.where(
				and(
					eq(assetPositionHistory.operationId, operationId),
					eq(assetPositionHistory.assetId, assetId),
					after
						? sql`(${assetPositionHistory.capturedAt}, ${assetPositionHistory.id}) > (${after.time}::timestamptz, ${after.id}::uuid)`
						: undefined,
				),
			)
			.orderBy(asc(assetPositionHistory.capturedAt), asc(assetPositionHistory.id))
			.limit(batchSize)
		if (rows.length > 0) yield rows
		const last = rows.at(-1)
		if (!last || rows.length < batchSize) return
		after = { time: last.time, id: last.id }
	}
}
