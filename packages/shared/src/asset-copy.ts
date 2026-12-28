// « Reprendre des moyens » : the queries and the copy transaction behind
// `assetCopy` (routers/asset-copy.ts). A copy keeps no link to the original:
// the new rows only share a name, a Type and a Team name with it.

import {
	and,
	asc,
	assetTypes,
	assets,
	db,
	eq,
	exists,
	inArray,
	isNull,
	not,
	type operations,
	teams,
	trackers,
} from '@faufil/db'
import {
	type AssetTypeProfile,
	type IconName,
	assetCopyNameKey,
	generateId,
	nextPosition,
} from '@faufil/domain'
import { type InsertedAssets, insertAssets } from './asset-insert'

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

// A Moyen one can take back: permanent (a temporary one carries a person's name),
// not archived, and not a Faux Moyen (one with a `fake` Tracker). `operationId` is an
// id, or the `operations.id` column when joined from a list of Operations.
export function copyableAssetsOf(
	operationId: string | typeof operations.id,
	organizationId: string,
) {
	return and(
		eq(assets.operationId, operationId),
		eq(assets.organizationId, organizationId),
		eq(assets.temporary, false),
		isNull(assets.archivedAt),
		not(
			exists(
				db
					.select({ id: trackers.id })
					.from(trackers)
					.where(and(eq(trackers.assetId, assets.id), eq(trackers.kind, 'fake'))),
			),
		),
	)
}

export interface SourceAsset {
	id: string
	name: string
	teamId: string | null
	teamName: string | null
	typeName: string
	typeIcon: IconName
	typeProfile: AssetTypeProfile
}

// The copyable Moyens of one Organization in the source Operation, in their
// on-screen order: Team by Team, then those without a Team, each by position.
export async function loadSourceAssets(
	sourceOperationId: string,
	organizationId: string,
	assetIds?: string[],
): Promise<SourceAsset[]> {
	const filter = copyableAssetsOf(sourceOperationId, organizationId)
	const rows = await db
		.select({
			id: assets.id,
			name: assets.name,
			teamId: assets.teamId,
			teamName: teams.name,
			teamPosition: teams.position,
			typeName: assetTypes.name,
			typeIcon: assetTypes.icon,
			typeProfile: assetTypes.profile,
		})
		.from(assets)
		.innerJoin(assetTypes, eq(assetTypes.id, assets.assetTypeId))
		.leftJoin(teams, eq(teams.id, assets.teamId))
		.where(assetIds ? and(filter, inArray(assets.id, assetIds)) : filter)
		.orderBy(asc(teams.position), asc(assets.position), asc(assets.createdAt), asc(assets.id))
	return rows.map(({ teamPosition: _teamPosition, ...row }) => row)
}

// Lower-cased, accent-free names of the Organization's Moyens already in the
// Operation, to mark « Déjà présent » in the preview.
export async function presentAssetNameKeys(
	operationId: string,
	organizationId: string,
): Promise<Set<string>> {
	const rows = await db
		.select({ name: assets.name })
		.from(assets)
		.where(
			and(
				eq(assets.operationId, operationId),
				eq(assets.organizationId, organizationId),
				isNull(assets.archivedAt),
			),
		)
	return new Set(rows.map((row) => assetCopyNameKey(row.name)))
}

const typeKey = (profile: string, name: string) => `${profile}|${assetCopyNameKey(name)}`

// The Operation's Type for each source Type, same name and same profile; a missing
// one is copied once, at the end of the catalog.
async function resolveTypes(
	tx: Tx,
	operationId: string,
	sources: SourceAsset[],
): Promise<Map<string, string>> {
	const existing = await tx.select().from(assetTypes).where(eq(assetTypes.operationId, operationId))
	const idByKey = new Map(existing.map((row) => [typeKey(row.profile, row.name), row.id]))
	const positions = existing.map((row) => row.position)
	for (const source of sources) {
		const key = typeKey(source.typeProfile, source.typeName)
		if (idByKey.has(key)) continue
		const id = generateId()
		const position = nextPosition(positions)
		positions.push(position)
		await tx.insert(assetTypes).values({
			id,
			operationId,
			name: source.typeName,
			profile: source.typeProfile,
			icon: source.typeIcon,
			position,
		})
		idByKey.set(key, id)
	}
	return idByKey
}

// One transaction: an error anywhere leaves nothing behind.
export async function copyAssets(input: {
	operationId: string
	organizationId: string
	sources: SourceAsset[]
}): Promise<InsertedAssets> {
	const { operationId, organizationId, sources } = input
	return db.transaction(async (tx) => {
		const typeIdByKey = await resolveTypes(tx, operationId, sources)
		const rows = sources.map((source) => ({
			name: source.name,
			assetTypeId: typeIdByKey.get(typeKey(source.typeProfile, source.typeName)) as string,
			teamName: source.teamName,
		}))
		return insertAssets(tx, { operationId, organizationId, rows })
	})
}
