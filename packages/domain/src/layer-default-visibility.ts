// What the layer tree shows by default, the only view the
// public link has: a Calque is shown when it and every ancestor are
// `defaultVisible`, a Source when it is `defaultVisible` and its Calque (if any)
// is shown. Objets de calque follow their Calque. A Calque whose parent chain is
// broken (missing parent, cycle) is not shown.
export interface DefaultVisibilityLayerRow {
	id: string
	parentLayerId: string | null
	defaultVisible: boolean
}

export interface DefaultVisibilitySourceRow {
	id: string
	layerId: string | null
	defaultVisible: boolean
}

export interface DefaultShownLayerIds {
	layerIds: Set<string>
	sourceIds: Set<string>
}

export function defaultShownLayerIds(
	layers: readonly DefaultVisibilityLayerRow[],
	sources: readonly DefaultVisibilitySourceRow[],
): DefaultShownLayerIds {
	const byId = new Map(layers.map((row) => [row.id, row]))
	const shown = new Map<string, boolean>()

	const isShown = (id: string, visiting: Set<string>): boolean => {
		const known = shown.get(id)
		if (known !== undefined) return known
		const row = byId.get(id)
		if (!row || visiting.has(id)) return false
		visiting.add(id)
		const result =
			row.defaultVisible && (row.parentLayerId === null || isShown(row.parentLayerId, visiting))
		shown.set(id, result)
		return result
	}

	const layerIds = new Set(layers.filter((row) => isShown(row.id, new Set())).map((row) => row.id))
	const sourceIds = new Set(
		sources
			.filter((row) => row.defaultVisible && (row.layerId === null || layerIds.has(row.layerId)))
			.map((row) => row.id),
	)
	return { layerIds, sourceIds }
}

// The tree as shown by default: hidden Calques, their whole content and hidden
// Sources are left out.
export function defaultLayerTreeView<
	L extends DefaultVisibilityLayerRow,
	F extends { layerId: string },
	S extends DefaultVisibilitySourceRow,
>(tree: { layers: L[]; features: F[]; sources: S[] }): {
	layers: L[]
	features: F[]
	sources: S[]
} {
	const shown = defaultShownLayerIds(tree.layers, tree.sources)
	return {
		layers: tree.layers.filter((row) => shown.layerIds.has(row.id)),
		features: tree.features.filter((row) => shown.layerIds.has(row.layerId)),
		sources: tree.sources.filter((row) => shown.sourceIds.has(row.id)),
	}
}
