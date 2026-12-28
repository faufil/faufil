// Stand-ins for `@/components/map-layer-dialogs` in the LayersPanel tests: the
// catalog window renders nothing, a Source's dialogs say which Source they hold.

type Source = { name: string } | null

export function AddMapLayerDialog() {
	return null
}

export function EditMapLayerDialog({ mapLayer }: { mapLayer: Source }) {
	return mapLayer && <p>{`Modifier ${mapLayer.name}`}</p>
}

export function DeleteMapLayerDialog({ mapLayer }: { mapLayer: Source }) {
	return mapLayer && <p>{`Supprimer ${mapLayer.name}`}</p>
}
