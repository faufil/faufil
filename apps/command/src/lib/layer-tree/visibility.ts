// What one workstation shows of the Calque tree. The box of
// a row is a local choice (initial value: `defaultVisible`); the eye of a row
// sets `defaultVisible` for everyone (Admin and Éditeur). Stored per user and
// per Operation, never sent to the server, storage injected for tests.
import { ancestorLayerIds } from './tree'
import type { WireLayerTree } from './types'

const KEY_PREFIX = 'faufil-layer-visibility-'

// id (Calque, Objet or Source) -> shown on this workstation.
export type LayerVisibilityOverrides = Record<string, boolean>

type ReadableStorage = Pick<Storage, 'getItem'>
type WritableStorage = Pick<Storage, 'setItem'>

function buildKey(userId: string, operationId: string): string {
	return `${KEY_PREFIX}${userId}-${operationId}`
}

export function loadLayerVisibilityOverrides(
	storage: ReadableStorage,
	userId: string,
	operationId: string,
): LayerVisibilityOverrides {
	const stored = storage.getItem(buildKey(userId, operationId))
	if (stored === null) return {}
	try {
		const parsed: unknown = JSON.parse(stored)
		if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
			return Object.fromEntries(
				Object.entries(parsed).filter(
					(entry): entry is [string, boolean] => typeof entry[1] === 'boolean',
				),
			)
		}
	} catch {
		// Corrupted value: nothing stored.
	}
	return {}
}

export function persistLayerVisibilityOverrides(
	storage: WritableStorage,
	userId: string,
	operationId: string,
	overrides: LayerVisibilityOverrides,
): void {
	storage.setItem(buildKey(userId, operationId), JSON.stringify(overrides))
}

export function isShownHere(
	overrides: LayerVisibilityOverrides,
	id: string,
	defaultVisible: boolean,
): boolean {
	return overrides[id] ?? defaultVisible
}

// Local choice after toggling the box, dropping the entry when it just
// restates the default.
export function toggleLocalVisibility(
	overrides: LayerVisibilityOverrides,
	id: string,
	defaultVisible: boolean,
): LayerVisibilityOverrides {
	const next = !isShownHere(overrides, id, defaultVisible)
	const { [id]: _previous, ...rest } = overrides
	return next === defaultVisible ? rest : { ...rest, [id]: next }
}

// Drop entries for rows that no longer exist; same reference when nothing changed.
export function cleanLayerVisibilityOverrides(
	overrides: LayerVisibilityOverrides,
	knownIds: ReadonlySet<string>,
): LayerVisibilityOverrides {
	const entries = Object.entries(overrides)
	const kept = entries.filter(([id]) => knownIds.has(id))
	return kept.length === entries.length ? overrides : Object.fromEntries(kept)
}

// Shared default of any row of the tree: a Calque or a Source carries its own,
// an Objet has none (shown unless a local choice says otherwise).
export function defaultVisibleOfItem(tree: WireLayerTree, id: string): boolean {
	return (
		tree.layers.find((layer) => layer.id === id)?.defaultVisible ??
		tree.sources.find((source) => source.id === id)?.defaultVisible ??
		true
	)
}

// The map shows a row only if its own box and every ancestor's box are checked.
export function isShownOnMap(
	tree: WireLayerTree,
	overrides: LayerVisibilityOverrides,
	id: string,
): boolean {
	return [...ancestorLayerIds(tree, id), id].every((itemId) =>
		isShownHere(overrides, itemId, defaultVisibleOfItem(tree, itemId)),
	)
}

export type CheckState = 'checked' | 'unchecked' | 'indeterminate'

// A dash on a checked Calque whose content is partly unchecked, at any depth.
export function layerCheckState(
	tree: WireLayerTree,
	overrides: LayerVisibilityOverrides,
	layerId: string,
): CheckState {
	const checked = (id: string) => isShownHere(overrides, id, defaultVisibleOfItem(tree, id))
	if (!checked(layerId)) return 'unchecked'
	const under = (id: string): boolean =>
		tree.features.some((f) => f.layerId === id && !checked(f.id)) ||
		tree.sources.some((s) => s.layerId === id && !checked(s.id)) ||
		tree.layers.some((l) => l.parentLayerId === id && (!checked(l.id) || under(l.id)))
	return under(layerId) ? 'indeterminate' : 'checked'
}
