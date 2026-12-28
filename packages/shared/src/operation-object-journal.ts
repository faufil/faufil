import type { LogEntryEventCode, LogEntryTargetType } from '@faufil/domain'

import { logSystemEvent } from './system-journal'

// The Journal lines of the Operation's own structure: an Équipe, a Balise, a
// Source raster and the three Type catalogs. Each create, update and delete writes one
// `system` entry visible to the Operation, named after the object like LAYER_CREATED;
// a reorder writes nothing (its procedures never call this module).

interface JournaledKind {
	label: string
	feminine: boolean
	created: LogEntryEventCode
	updated?: LogEntryEventCode
	deleted: LogEntryEventCode
}

const KINDS = {
	team: {
		label: 'Équipe',
		feminine: true,
		created: 'TEAM_CREATED',
		updated: 'TEAM_RENAMED',
		deleted: 'TEAM_DELETED',
	},
	tracker: {
		label: 'Balise',
		feminine: true,
		created: 'TRACKER_CREATED',
		deleted: 'TRACKER_DELETED',
	},
	mapLayer: {
		label: 'Source raster',
		feminine: true,
		created: 'MAP_LAYER_CREATED',
		updated: 'MAP_LAYER_UPDATED',
		deleted: 'MAP_LAYER_DELETED',
	},
	poiType: {
		label: 'Type de POI',
		feminine: false,
		created: 'POI_TYPE_CREATED',
		updated: 'POI_TYPE_UPDATED',
		deleted: 'POI_TYPE_DELETED',
	},
	zoneType: {
		label: 'Type de Zone',
		feminine: false,
		created: 'ZONE_TYPE_CREATED',
		updated: 'ZONE_TYPE_UPDATED',
		deleted: 'ZONE_TYPE_DELETED',
	},
	assetType: {
		label: 'Type de Moyen',
		feminine: false,
		created: 'ASSET_TYPE_CREATED',
		updated: 'ASSET_TYPE_UPDATED',
		deleted: 'ASSET_TYPE_DELETED',
	},
} as const satisfies Partial<Record<LogEntryTargetType, JournaledKind>>

export type JournaledObjectKind = keyof typeof KINDS
type Action = 'created' | 'updated' | 'deleted'

// A Balise is named by its label, never its secret.
export interface JournaledObject {
	id: string
	operationId: string
	name?: string
	label?: string
}

const VERBS: Record<Action, string> = { created: 'créé', updated: 'modifié', deleted: 'supprimé' }

function write(
	actorId: string,
	kind: JournaledObjectKind,
	action: Action,
	object: JournaledObject,
	description?: string,
) {
	const { label, feminine, ...codes }: JournaledKind = KINDS[kind]
	const code = codes[action]
	if (!code) return
	const name = object.name ?? object.label ?? ''
	logSystemEvent({
		operationId: object.operationId,
		actorId,
		code,
		description: description ?? `${label} « ${name} » ${VERBS[action]}${feminine ? 'e' : ''}.`,
		visibility: 'OPERATION',
		targetType: kind,
		targetId: object.id,
		targetLabel: name,
	})
}

// Each returns the object it journals, so a procedure can end on `return journalCreated(…)`.
export function journalCreated<T extends JournaledObject>(
	actorId: string,
	kind: JournaledObjectKind,
	object: T,
): T {
	write(actorId, kind, 'created', object)
	return object
}

export function journalDeleted(
	actorId: string,
	kind: JournaledObjectKind,
	object: JournaledObject,
) {
	write(actorId, kind, 'deleted', object)
}

// An edit form sends every field, so a save that changes nothing writes no line. An
// Équipe only has a name: its update is a rename.
export function journalUpdated<T extends { id: string; operationId: string; name: string }>(
	actorId: string,
	kind: Exclude<JournaledObjectKind, 'tracker'>,
	before: T,
	after: T,
	changes: Partial<Record<keyof T, unknown>>,
): T {
	const changed = (Object.keys(changes) as (keyof T)[]).some(
		(key) => changes[key] !== undefined && before[key] !== after[key],
	)
	if (!changed) return after
	const rename = `Équipe « ${before.name} » renommée en « ${after.name} ».`
	write(actorId, kind, 'updated', after, kind === 'team' ? rename : undefined)
	return after
}

// `tracker.spawnFakes` — one line for the whole batch, like ASSETS_COPIED.
export function journalFakesSpawned<T>(actorId: string, operationId: string, created: T[]) {
	logSystemEvent({
		operationId,
		actorId,
		code: 'TRACKER_CREATED',
		description: `${created.length} Balise(s) d'exercice créée(s) avec leur Moyen.`,
		visibility: 'OPERATION',
	})
	return created
}
