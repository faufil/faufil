import { assets, count, db, eq, inArray, operationOrganizations, organizations } from '@faufil/db'
import type { OperationPerimeter, OperationStats } from '@faufil/domain'
import { countPeopleByOperation } from '../person-accounts'

// The DB stores the Périmètre as four flat, independently-nullable
// columns (schema.ts); every reader that hands an Operation row to a caller nests
// them into one `perimeter` object (or `null`) matching operationSchema, so the two
// shapes never drift apart. Shared here (rather than duplicated) because both
// operation.ts's own row mapper and operationMember.listMine's hand-picked select
// need it.
export function derivePerimeter(row: {
	perimeterWest: number | null
	perimeterSouth: number | null
	perimeterEast: number | null
	perimeterNorth: number | null
}): OperationPerimeter | null {
	const { perimeterWest, perimeterSouth, perimeterEast, perimeterNorth } = row
	return perimeterWest !== null &&
		perimeterSouth !== null &&
		perimeterEast !== null &&
		perimeterNorth !== null
		? { west: perimeterWest, south: perimeterSouth, east: perimeterEast, north: perimeterNorth }
		: null
}

// Shared by operation.list and operationMember.listMine — both render the same
// Operation summary card (participating Organizations, owner highlight, Asset/
// member counts) client-side.
export async function attachOperationStats<
	T extends { id: string; owningOrganizationId: string | null },
>(rows: T[]): Promise<(T & OperationStats)[]> {
	if (rows.length === 0) return []
	const ids = rows.map((row) => row.id)

	const [orgRows, assetCounts, memberCounts] = await Promise.all([
		db
			.select({
				operationId: operationOrganizations.operationId,
				id: organizations.id,
				name: organizations.name,
				tag: organizations.tag,
				logoUrl: organizations.logoUrl,
			})
			.from(operationOrganizations)
			.innerJoin(organizations, eq(organizations.id, operationOrganizations.organizationId))
			.where(inArray(operationOrganizations.operationId, ids)),
		db
			.select({ operationId: assets.operationId, value: count() })
			.from(assets)
			.where(inArray(assets.operationId, ids))
			.groupBy(assets.operationId),
		countPeopleByOperation(ids),
	])

	const assetCountByOperation = new Map(assetCounts.map((row) => [row.operationId, row.value]))
	const memberCountByOperation = new Map(memberCounts.map((row) => [row.operationId, row.value]))

	return rows.map((row) => ({
		...row,
		organizations: orgRows
			.filter((org) => org.operationId === row.id)
			.map((org) => ({
				id: org.id,
				name: org.name,
				tag: org.tag,
				logoUrl: org.logoUrl,
				isOwner: org.id === row.owningOrganizationId,
			})),
		assetCount: assetCountByOperation.get(row.id) ?? 0,
		memberCount: memberCountByOperation.get(row.id) ?? 0,
	}))
}
