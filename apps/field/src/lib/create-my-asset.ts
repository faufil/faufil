import type { AssetTypeProfile } from '@faufil/domain'

// The Type « Créer mon moyen » starts on: the first pedestrian Type of the
// Operation, or the first of the list when there is none.
export function initialAssetTypeId(types: { id: string; profile: AssetTypeProfile }[]) {
	return (types.find((type) => type.profile === 'pedestrian') ?? types[0])?.id ?? null
}
