export interface FilterableMoyen {
	id: string
	name: string
	statusId: string | null
	teamId: string | null
	assetTypeId?: string
}

export interface MoyenNames {
	teamNameById: ReadonlyMap<string, string>
	crewNamesByAsset: ReadonlyMap<string, string[]>
	typeNameById?: ReadonlyMap<string, string>
}

// The names a Moyen is found by: its own, its Team's, its Type's (when the Types are given)
// and its crew's.
export function namesOf(asset: FilterableMoyen, names: MoyenNames): string[] {
	const lookup = (map: ReadonlyMap<string, string> | undefined, id: string | null | undefined) =>
		(id && map?.get(id)) || ''
	return [
		asset.name,
		lookup(names.teamNameById, asset.teamId),
		lookup(names.typeNameById, asset.assetTypeId),
		...(names.crewNamesByAsset.get(asset.id) ?? []),
	]
}
