// The editable part of an Objet de calque as the sheet holds it, and
// the rules for sending it back: which fields changed, and whether someone else
// changed the same field meanwhile.

export interface AttributeRow {
	// Stable React key: the key text itself changes while the user types it.
	rowId: string
	key: string
	value: string
}

export interface FeatureDraft {
	name: string
	description: string
	properties: Record<string, string>
}

export type DraftField = keyof FeatureDraft

export function propertiesToRows(properties: Record<string, string>): AttributeRow[] {
	return Object.entries(properties).map(([key, value], index) => ({
		rowId: `attr-${index}-${key}`,
		key,
		value,
	}))
}

// Rows with a blank key are not attributes yet (the user is still typing); a key
// typed twice keeps its last value.
export function rowsToProperties(rows: AttributeRow[]): Record<string, string> {
	const properties: Record<string, string> = {}
	for (const row of rows) {
		const key = row.key.trim()
		if (key !== '') properties[key] = row.value
	}
	return properties
}

function sameProperties(a: Record<string, string>, b: Record<string, string>): boolean {
	const keys = Object.keys(a)
	return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key])
}

export function sameField<F extends DraftField>(
	field: F,
	a: FeatureDraft[F],
	b: FeatureDraft[F],
): boolean {
	if (field === 'properties') {
		return sameProperties(a as Record<string, string>, b as Record<string, string>)
	}
	return a === b
}

// The fields of `draft` that differ from `server`.
export function changedFields(draft: FeatureDraft, server: FeatureDraft): DraftField[] {
	const fields: DraftField[] = ['name', 'description', 'properties']
	return fields.filter((field) => !sameField(field, draft[field], server[field]))
}

// The fields the user is sending that someone else saved a different value of
// since the sheet last agreed with the server (`base`): « le dernier enregistré
// gagne », and the one who overwrote is told.
export function conflictingFields(
	sending: DraftField[],
	base: FeatureDraft,
	latestServer: FeatureDraft,
): DraftField[] {
	return sending.filter((field) => !sameField(field, base[field], latestServer[field]))
}
