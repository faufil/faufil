import {
	assetTypes,
	assets,
	count,
	db,
	eq,
	poiTypes,
	pointsOfInterest,
	zoneTypes,
	zones,
} from '@faufil/db'
import { TRPCError } from '@trpc/server'

// A type still referenced by a POI, a Zone or a Moyen can't be deleted (the
// foreign key refuses it). The refusal names how many objects use it, never the SQL.
export interface TypeInUseCause {
	code: 'TYPE_IN_USE'
	kind: TypeKind
	count: number
}

export function isTypeInUseCause(cause: unknown): cause is TypeInUseCause {
	return (
		typeof cause === 'object' &&
		cause !== null &&
		(cause as { code?: unknown }).code === 'TYPE_IN_USE' &&
		typeof (cause as { count?: unknown }).count === 'number'
	)
}

// The HTTP error's `data.typeInUse`, read by the App Coordination (mutation-error-message.ts).
export function withTypeInUse<T extends { data: object }>(shape: T, cause: TypeInUseCause): T {
	return { ...shape, data: { ...shape.data, typeInUse: { kind: cause.kind, count: cause.count } } }
}

// What uses each kind of type, and the type's own delete.
const USAGE = {
	poi: {
		table: pointsOfInterest,
		column: pointsOfInterest.poiTypeId,
		noun: 'POIs',
		remove: (id: string) => db.delete(poiTypes).where(eq(poiTypes.id, id)),
	},
	zone: {
		table: zones,
		column: zones.zoneTypeId,
		noun: 'Zones',
		remove: (id: string) => db.delete(zoneTypes).where(eq(zoneTypes.id, id)),
	},
	asset: {
		table: assets,
		column: assets.assetTypeId,
		noun: 'Assets',
		remove: (id: string) => db.delete(assetTypes).where(eq(assetTypes.id, id)),
	},
} as const

export type TypeKind = keyof typeof USAGE

async function countUsage(kind: TypeKind, typeId: string): Promise<number> {
	const { table, column } = USAGE[kind]
	const [row] = await db.select({ value: count() }).from(table).where(eq(column, typeId))
	return row?.value ?? 0
}

function typeInUseError(kind: TypeKind, used: number): TRPCError {
	const cause: TypeInUseCause = { code: 'TYPE_IN_USE', kind, count: used }
	return new TRPCError({
		code: 'CONFLICT',
		message: `This type is still used by ${used} ${USAGE[kind].noun}.`,
		cause,
	})
}

function isForeignKeyViolation(error: unknown): boolean {
	for (let e: unknown = error; e; e = (e as { cause?: unknown }).cause) {
		if ((e as { code?: unknown }).code === '23503') return true
	}
	return false
}

// Checked first for the count; the foreign key still decides when an object is
// created with this type between the check and the delete.
export async function deleteTypeUnlessUsed(kind: TypeKind, typeId: string): Promise<void> {
	const used = await countUsage(kind, typeId)
	if (used > 0) throw typeInUseError(kind, used)
	try {
		await USAGE[kind].remove(typeId)
	} catch (error) {
		if (!isForeignKeyViolation(error)) throw error
		throw typeInUseError(kind, Math.max(await countUsage(kind, typeId), 1))
	}
}
