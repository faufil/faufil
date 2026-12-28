// The public link shows the layer tree as shown by default
// and is never sent what is hidden by default: not in `layer.tree`,
// `mapLayer.list` or `layerLink.list`, nor the files of an Image calée or a
// Calque lié. Everyone else reads the whole tree.
import {
	type SQL,
	and,
	db,
	eq,
	inArray,
	isNull,
	layers,
	logEntries,
	mapLayers,
	not,
	or,
} from '@faufil/db'
import {
	type DefaultShownLayerIds,
	type DefaultVisibilityLayerRow,
	type DefaultVisibilitySourceRow,
	type LogEntryEventCode,
	defaultLayerTreeView,
	defaultShownLayerIds,
} from '@faufil/domain'

import { isPublicLinkServiceUser } from './routers/message-attachment-rows'

// `null` = not the public link's service account: no restriction.
export async function publicLinkLayerScope(
	userId: string,
	operationId: string,
): Promise<DefaultShownLayerIds | null> {
	if (!(await isPublicLinkServiceUser(userId))) return null
	const [layerRows, sourceRows] = await Promise.all([
		db
			.select({
				id: layers.id,
				parentLayerId: layers.parentLayerId,
				defaultVisible: layers.defaultVisible,
			})
			.from(layers)
			.where(eq(layers.operationId, operationId)),
		db
			.select({
				id: mapLayers.id,
				layerId: mapLayers.layerId,
				defaultVisible: mapLayers.defaultVisible,
			})
			.from(mapLayers)
			.where(eq(mapLayers.operationId, operationId)),
	])
	return defaultShownLayerIds(layerRows, sourceRows)
}

// `layer.tree` as this user may read it.
export async function layerTreeForUser<
	L extends DefaultVisibilityLayerRow,
	F extends { layerId: string },
	S extends DefaultVisibilitySourceRow,
>(userId: string, tree: { layers: L[]; features: F[]; sources: S[] }) {
	return (await isPublicLinkServiceUser(userId)) ? defaultLayerTreeView(tree) : tree
}

// `mapLayer.list` rows (Sources) as this user may read them.
export async function sourcesForUser<S extends { id: string }>(
	userId: string,
	operationId: string,
	rows: S[],
): Promise<S[]> {
	const scope = await publicLinkLayerScope(userId, operationId)
	return scope ? rows.filter((row) => scope.sourceIds.has(row.id)) : rows
}

// `layerLink.list` rows (one per Calque lié) as this user may read them.
export async function layerLinksForUser<K extends { layerId: string }>(
	userId: string,
	operationId: string,
	rows: K[],
): Promise<K[]> {
	const scope = await publicLinkLayerScope(userId, operationId)
	return scope ? rows.filter((row) => scope.layerIds.has(row.layerId)) : rows
}

// The Journal entries that name a Calque or a Source. A converted Objet is left
// out: its entry targets the POI or Zone it became, which the link shows anyway.
const LAYER_CODES: LogEntryEventCode[] = [
	'LAYER_CREATED',
	'LAYER_DELETED',
	'LAYER_MOVED',
	'LAYER_IMPORTED',
	'LAYER_LINK_REFRESHED',
	'LAYER_EXPORTED',
	'MAP_LAYER_CREATED',
	'MAP_LAYER_UPDATED',
	'MAP_LAYER_DELETED',
]

// `logEntry.list`/`subscribe` for the public link: an entry about a Calque or a
// Source is served only while its target is shown by default. Fails closed: a
// deleted Calque, or an entry written before it carried its target, stays out.
// `undefined` = no restriction.
export async function journalConditionForUser(
	userId: string,
	operationId: string,
): Promise<SQL | undefined> {
	const scope = await publicLinkLayerScope(userId, operationId)
	if (!scope) return undefined
	return or(
		isNull(logEntries.code),
		not(inArray(logEntries.code, LAYER_CODES)),
		and(eq(logEntries.targetType, 'layer'), inArray(logEntries.targetId, [...scope.layerIds])),
		and(eq(logEntries.targetType, 'mapLayer'), inArray(logEntries.targetId, [...scope.sourceIds])),
	)
}

// For the HTTP file routes: is this Calque (`layerId`) or Source (`sourceId`)
// hidden from this user?
export async function isLayerItemHiddenFromUser(
	userId: string,
	operationId: string,
	item: { layerId: string } | { sourceId: string },
): Promise<boolean> {
	const scope = await publicLinkLayerScope(userId, operationId)
	if (!scope) return false
	return 'layerId' in item ? !scope.layerIds.has(item.layerId) : !scope.sourceIds.has(item.sourceId)
}
