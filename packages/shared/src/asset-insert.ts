// The transaction step shared by « Reprendre des moyens » (asset-copy.ts)
// and « Importer des moyens » (routers/asset-import.ts): find or create each Team by
// name for the Organization, then insert the Moyens at the end of their Team, with
// « Disponible ».

import { asc, assetStatusDefinitions, assets, db, eq, teams } from '@faufil/db'
import { assetCopyNameKey, generateId, nextPosition } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
type AssetRow = typeof assets.$inferSelect
type TeamRow = typeof teams.$inferSelect

export interface InsertedAssets {
	assets: AssetRow[]
	teams: TeamRow[]
}

// The Organization's Team of the same name for each row's Team; a missing one is
// created at the end of the Operation's list.
async function resolveTeams(
	tx: Tx,
	operationId: string,
	organizationId: string,
	sources: readonly { teamName: string | null }[],
): Promise<{ idByKey: Map<string, string>; created: TeamRow[] }> {
	const existing = await tx.select().from(teams).where(eq(teams.operationId, operationId))
	const idByKey = new Map(
		existing
			.filter((row) => row.organizationId === organizationId)
			.map((row) => [assetCopyNameKey(row.name), row.id]),
	)
	const positions = existing.map((row) => row.position)
	const created: TeamRow[] = []
	for (const source of sources) {
		if (source.teamName === null) continue
		const key = assetCopyNameKey(source.teamName)
		if (idByKey.has(key)) continue
		const position = nextPosition(positions)
		positions.push(position)
		const [row] = await tx
			.insert(teams)
			.values({ id: generateId(), name: source.teamName, operationId, organizationId, position })
			.returning()
		if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' })
		created.push(row)
		idByKey.set(key, row.id)
	}
	return { idByKey, created }
}

// The status a Moyen created by hand gets: « Disponible ».
async function initialStatusId(tx: Tx, operationId: string): Promise<string> {
	const statuses = await tx
		.select({ id: assetStatusDefinitions.id, code: assetStatusDefinitions.code })
		.from(assetStatusDefinitions)
		.where(eq(assetStatusDefinitions.operationId, operationId))
		.orderBy(asc(assetStatusDefinitions.createdAt), asc(assetStatusDefinitions.id))
	const status = statuses.find((row) => row.code === 'available') ?? statuses[0]
	if (!status) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'No asset status' })
	return status.id
}

// Next free position per périmètre (a Team, or `null` for « sans équipe »).
async function positionAllocator(tx: Tx, operationId: string) {
	const rows = await tx
		.select({ teamId: assets.teamId, position: assets.position })
		.from(assets)
		.where(eq(assets.operationId, operationId))
	const byScope = new Map<string | null, number[]>()
	for (const row of rows) {
		const list = byScope.get(row.teamId) ?? []
		list.push(row.position)
		byScope.set(row.teamId, list)
	}
	return (teamId: string | null) => {
		const list = byScope.get(teamId) ?? []
		const position = nextPosition(list)
		list.push(position)
		byScope.set(teamId, list)
		return position
	}
}

// A Moyen to create: a name, a Type of the Operation and a Team name (found or
// created for this Organization), from a copy or a file.
export interface NewAsset {
	name: string
	assetTypeId: string
	teamName: string | null
}

// Inside the caller's transaction, at the end of each Team, with « Disponible ».
export async function insertAssets(
	tx: Tx,
	input: { operationId: string; organizationId: string; rows: readonly NewAsset[] },
): Promise<InsertedAssets> {
	const { operationId, organizationId, rows } = input
	const resolvedTeams = await resolveTeams(tx, operationId, organizationId, rows)
	const statusId = await initialStatusId(tx, operationId)
	const nextPositionIn = await positionAllocator(tx, operationId)
	const values = rows.map((row) => {
		const teamId =
			row.teamName === null
				? null
				: (resolvedTeams.idByKey.get(assetCopyNameKey(row.teamName)) ?? null)
		return {
			id: generateId(),
			name: row.name,
			assetTypeId: row.assetTypeId,
			organizationId,
			operationId,
			teamId,
			statusId,
			position: nextPositionIn(teamId),
		}
	})
	const inserted = await tx.insert(assets).values(values).returning()
	return { assets: inserted, teams: resolvedTeams.created }
}

// The rows of a file, each with a Type the caller checked belongs to the
// Operation. One transaction, like a copy.
export async function createAssets(input: {
	operationId: string
	organizationId: string
	rows: readonly NewAsset[]
}): Promise<InsertedAssets> {
	return db.transaction((tx) => insertAssets(tx, input))
}
