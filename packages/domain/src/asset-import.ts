// « Importer des moyens » depuis un fichier CSV ou Excel. Les lignes du
// fichier arrivent en chaînes de texte (csv.ts, ou le Web Worker de l'App
// Coordination pour un .xlsx) ; ici, les règles de l'aperçu et le schéma du serveur.
// Toutes les clés de valeurs du fichier vont dans des Map, jamais dans un objet : une
// cellule `__proto__` reste un texte ordinaire.

import { z } from 'zod'

import { assetCopyNameKey } from './asset-copy'
import { isBlankRow } from './csv'

export const ASSET_IMPORT_MAX_ROWS = 500
export const ASSET_IMPORT_MAX_BYTES = 2 * 1024 * 1024
export const ASSET_IMPORT_NAME_MAX = 100
export const ASSET_IMPORT_TEAM_NAME_MAX = 100

// Le nom de `asset.create` (non vide), sans les espaces autour et borné, pour qu'un
// fichier mal découpé ne crée pas un Moyen d'un paragraphe.
export const assetImportNameSchema = z.string().trim().min(1).max(ASSET_IMPORT_NAME_MAX)

export const assetImportRowSchema = z.object({
	name: assetImportNameSchema,
	assetTypeId: z.string().uuid(),
	teamName: z.string().trim().min(1).max(ASSET_IMPORT_TEAM_NAME_MAX).nullable(),
})
export type AssetImportRow = z.infer<typeof assetImportRowSchema>

export const assetImportInputSchema = z.object({
	operationId: z.string().uuid(),
	organizationId: z.string().uuid(),
	rows: z.array(assetImportRowSchema).min(1).max(ASSET_IMPORT_MAX_ROWS),
})
export type AssetImportInput = z.infer<typeof assetImportInputSchema>

export const assetImportResultSchema = z.object({ imported: z.number().int() })

export type AssetImportField = 'name' | 'type' | 'team'
export type AssetImportColumns = Record<AssetImportField, number | null>

// Titres reconnus d'office, comparés par assetCopyNameKey (sans accents ni majuscules).
const COLUMN_TITLES: Record<AssetImportField, string[]> = {
	name: ['nom', 'name', 'moyen', 'nom du moyen', 'asset', 'asset name', 'indicatif', 'callsign'],
	type: ['type', 'type de moyen', 'asset type', 'categorie', 'category'],
	team: ['equipe', 'team', 'groupe', 'group'],
}

export function guessAssetImportColumns(header: readonly string[]): AssetImportColumns {
	const keys = header.map(assetCopyNameKey)
	const columns: AssetImportColumns = { name: null, type: null, team: null }
	for (const field of ['name', 'type', 'team'] as const) {
		const index = keys.findIndex(
			(key, i) => COLUMN_TITLES[field].includes(key) && !Object.values(columns).includes(i),
		)
		columns[field] = index === -1 ? null : index
	}
	return columns
}

// Sans colonne Type, un seul choix vaut pour tout le fichier, sous cette clé.
export const WHOLE_FILE_TYPE_KEY = ''

const cellAt = (row: readonly string[], index: number | null) =>
	index === null ? '' : (row[index] ?? '').trim()

// Les lignes de données non vides, avec leur numéro de ligne dans le fichier (1 pour
// la première).
export function assetImportDataRows(rows: readonly (readonly string[])[], hasHeader: boolean) {
	return rows
		.map((cells, index) => ({ cells, line: index + 1 }))
		.slice(hasHeader ? 1 : 0)
		.filter((row) => !isBlankRow(row.cells))
}

// Les valeurs de la colonne Type qu'aucun type de l'Opération ne porte : chacune
// attend un choix. Clé : assetCopyNameKey de la valeur ; valeur : le texte affiché.
export function assetImportTypesToChoose(input: {
	rows: readonly (readonly string[])[]
	hasHeader: boolean
	columns: AssetImportColumns
	types: readonly { id: string; name: string }[]
}): Map<string, string> {
	const toChoose = new Map<string, string>()
	if (input.columns.type === null) {
		toChoose.set(WHOLE_FILE_TYPE_KEY, '')
		return toChoose
	}
	const known = new Set(input.types.map((type) => assetCopyNameKey(type.name)))
	for (const { cells } of assetImportDataRows(input.rows, input.hasHeader)) {
		const value = cellAt(cells, input.columns.type)
		const key = assetCopyNameKey(value)
		if (!known.has(key) && !toChoose.has(key)) toChoose.set(key, value)
	}
	return toChoose
}

export type AssetImportLineStatus =
	| 'ready'
	| 'already-present'
	| 'duplicate'
	| 'type-skipped'
	| 'empty-name'
	| 'name-too-long'
	| 'type-to-choose'

export interface AssetImportLine {
	line: number
	name: string
	typeValue: string
	teamName: string | null
	assetTypeId: string | null
	status: AssetImportLineStatus
}

// Une ligne cochable peut partir au serveur ; seules les lignes « ready » sont
// cochées d'office.
export const isAssetImportLineSelectable = (line: AssetImportLine) =>
	line.status === 'ready' || line.status === 'already-present' || line.status === 'duplicate'

// `typeChoices` : pour une clé de assetImportTypesToChoose, l'id d'un type de
// l'Opération, ou `null` pour « Ne pas importer ». Une clé absente reste à choisir :
// rien n'est choisi d'office.
export function buildAssetImportPreview(input: {
	rows: readonly (readonly string[])[]
	hasHeader: boolean
	columns: AssetImportColumns
	types: readonly { id: string; name: string }[]
	typeChoices: ReadonlyMap<string, string | null>
	existingNames: readonly string[]
}): AssetImportLine[] {
	const typeIdByKey = new Map(input.types.map((type) => [assetCopyNameKey(type.name), type.id]))
	const present = new Set(input.existingNames.map(assetCopyNameKey))
	const seen = new Set<string>()
	return assetImportDataRows(input.rows, input.hasHeader).map(({ cells, line }) => {
		const name = cellAt(cells, input.columns.name)
		const typeValue = cellAt(cells, input.columns.type)
		const team = cellAt(cells, input.columns.team).slice(0, ASSET_IMPORT_TEAM_NAME_MAX)
		const typeKey = input.columns.type === null ? WHOLE_FILE_TYPE_KEY : assetCopyNameKey(typeValue)
		const assetTypeId =
			input.columns.type === null
				? input.typeChoices.get(WHOLE_FILE_TYPE_KEY)
				: (typeIdByKey.get(typeKey) ?? input.typeChoices.get(typeKey))
		const base = { line, name, typeValue, teamName: team === '' ? null : team }
		const status = lineStatus(name, assetTypeId, present, seen)
		return { ...base, assetTypeId: assetTypeId ?? null, status }
	})
}

function lineStatus(
	name: string,
	assetTypeId: string | null | undefined,
	present: Set<string>,
	seen: Set<string>,
): AssetImportLineStatus {
	if (name === '') return 'empty-name'
	if (name.length > ASSET_IMPORT_NAME_MAX) return 'name-too-long'
	if (assetTypeId === undefined) return 'type-to-choose'
	if (assetTypeId === null) return 'type-skipped'
	const key = assetCopyNameKey(name)
	if (present.has(key)) return 'already-present'
	if (seen.has(key)) return 'duplicate'
	seen.add(key)
	return 'ready'
}
