import {
	assetTypeTemplates,
	type db,
	eq,
	organizations,
	poiTypeTemplates,
	zoneTypeTemplates,
} from '@faufil/db'
import {
	type ActivityId,
	type ActivityLocale,
	type ActivityTypeSelection,
	type AddTypesFromActivityResult,
	type LocalizedName,
	generateId,
	getActivity,
	isTypeNameTaken,
	nextPosition,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

// Copies Types of an Activity into an Organization's templates. One path for
// both callers: `provisionOrganization` (every Type, into empty lists) and « Ajouter depuis une
// activité » (the chosen keys, after what is already there).
// - Each Type goes to the end of its list, in catalogue order.
// - A Type whose French or English name is already in the list, ignoring case and accents, is
//   skipped. Names added by this same call count, so nothing is copied twice.
// - The Organization row is locked first: two concurrent calls run one after the other, and the
//   second sees the Types the first added.

type KeyPick<T> = { selected: T[]; unknown: string[] }

function pickByKeys<T extends { key: string }>(
	types: readonly T[],
	keys?: readonly string[],
): KeyPick<T> {
	if (!keys) return { selected: [...types], unknown: [] }
	const known = new Set(types.map((type) => type.key))
	return {
		selected: types.filter((type) => keys.includes(type.key)),
		unknown: keys.filter((key) => !known.has(key)),
	}
}

// The rows to insert for one list: skips taken names, numbers the rest after the last position.
function rowsToAppend<T extends { name: LocalizedName }>(
	types: readonly T[],
	existing: readonly { name: string; position: number }[],
	locale: ActivityLocale,
): { type: T; name: string; position: number }[] {
	const names = existing.map((row) => row.name)
	const positions = existing.map((row) => row.position)
	const rows: { type: T; name: string; position: number }[] = []
	for (const type of types) {
		if (isTypeNameTaken(type.name, names)) continue
		const position = nextPosition(positions)
		rows.push({ type, name: type.name[locale], position })
		names.push(type.name.fr, type.name.en)
		positions.push(position)
	}
	return rows
}

export async function insertActivityTypes(
	tx: Transaction,
	input: {
		organizationId: string
		activity: ActivityId
		locale: ActivityLocale
		// Absent: every Type of the Activity.
		selection?: ActivityTypeSelection
	},
): Promise<AddTypesFromActivityResult> {
	const activity = getActivity(input.activity)
	const poi = pickByKeys(activity.poiTypes, input.selection?.poiTypeKeys)
	const zone = pickByKeys(activity.zoneTypes, input.selection?.zoneTypeKeys)
	const asset = pickByKeys(activity.assetTypes, input.selection?.assetTypeKeys)
	const unknown = [...poi.unknown, ...zone.unknown, ...asset.unknown]
	if (unknown.length > 0) {
		throw new TRPCError({
			code: 'BAD_REQUEST',
			message: `Not in activity ${input.activity}: ${unknown.join(', ')}`,
		})
	}

	await tx
		.select({ id: organizations.id })
		.from(organizations)
		.where(eq(organizations.id, input.organizationId))
		.for('update')

	const existingRows = (
		table: typeof poiTypeTemplates | typeof zoneTypeTemplates | typeof assetTypeTemplates,
	) =>
		tx
			.select({ name: table.name, position: table.position })
			.from(table)
			.where(eq(table.organizationId, input.organizationId))
	const poiRows = rowsToAppend(poi.selected, await existingRows(poiTypeTemplates), input.locale)
	const zoneRows = rowsToAppend(zone.selected, await existingRows(zoneTypeTemplates), input.locale)
	const assetRows = rowsToAppend(
		asset.selected,
		await existingRows(assetTypeTemplates),
		input.locale,
	)

	const commonFields = (row: { name: string; position: number }) => ({
		id: generateId(),
		organizationId: input.organizationId,
		name: row.name,
		position: row.position,
	})
	if (poiRows.length > 0) {
		await tx.insert(poiTypeTemplates).values(
			poiRows.map((row) => ({
				...commonFields(row),
				icon: row.type.icon,
				color: row.type.color,
				dangerous: row.type.dangerous,
			})),
		)
	}
	if (zoneRows.length > 0) {
		await tx.insert(zoneTypeTemplates).values(
			zoneRows.map((row) => ({
				...commonFields(row),
				strokeColor: row.type.strokeColor,
				strokeStyle: row.type.strokeStyle,
				strokeWidth: row.type.strokeWidth,
				fillColor: row.type.fillColor,
				defaultKind: row.type.defaultKind,
			})),
		)
	}
	if (assetRows.length > 0) {
		await tx
			.insert(assetTypeTemplates)
			.values(
				assetRows.map((row) => ({
					...commonFields(row),
					icon: row.type.icon,
					profile: row.type.profile,
				})),
			)
	}

	return { poiTypes: poiRows.length, zoneTypes: zoneRows.length, assetTypes: assetRows.length }
}
