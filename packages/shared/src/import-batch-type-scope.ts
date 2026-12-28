import { and, count, db, eq, inArray, poiTypes, zoneTypes } from '@faufil/db'
import type { CreateImportBatchInput } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

// Every Type a Lot d'import names must belong to the Operation it is written
// under (the same rule as every other write). A foreign or unknown Type
// answers NOT_FOUND before anything is written. The POI Types are checked in a single
// query over the distinct ids: a lot can carry thousands of points on a few Types.
// Returns the Zone Type, when the lot names one, for its `defaultKind`.
export async function resolveImportTypesInOperation(
	input: Pick<CreateImportBatchInput, 'operationId' | 'pois' | 'zones' | 'zoneTypeId'>,
) {
	const poiTypeIds = [...new Set(input.pois.map((poi) => poi.poiTypeId))]
	if (poiTypeIds.length > 0) {
		const [found] = await db
			.select({ value: count() })
			.from(poiTypes)
			.where(and(inArray(poiTypes.id, poiTypeIds), eq(poiTypes.operationId, input.operationId)))
		if (found?.value !== poiTypeIds.length) throw new TRPCError({ code: 'NOT_FOUND' })
	}

	// The schema already requires `zoneTypeId` whenever `zones` is non-empty.
	if (!input.zoneTypeId) return null
	const [zoneType] = await db
		.select({ id: zoneTypes.id, defaultKind: zoneTypes.defaultKind })
		.from(zoneTypes)
		.where(and(eq(zoneTypes.id, input.zoneTypeId), eq(zoneTypes.operationId, input.operationId)))
	if (!zoneType) throw new TRPCError({ code: 'NOT_FOUND' })
	return zoneType
}
