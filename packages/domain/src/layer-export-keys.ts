// The attributes a Calque export adds to each Objet so the
// app can read the file back as it was: path in the tree, name, description and
// effective style. They were renamed from `navis_*` to `faufil_*`; a file
// exported before still carries the old keys, which the import keeps reading.

export const LAYER_EXPORT_KEYS = {
	path: 'faufil_calque',
	name: 'faufil_nom',
	description: 'faufil_description',
	color: 'faufil_couleur',
	strokeWidth: 'faufil_epaisseur',
	fillOpacity: 'faufil_opacite',
} as const

export type LayerExportField = keyof typeof LAYER_EXPORT_KEYS

const LEGACY_PREFIX = 'navis_'
const PREFIX = 'faufil_'

const ALL_KEYS = new Set<string>(
	Object.values(LAYER_EXPORT_KEYS).flatMap((key) => [key, key.replace(PREFIX, LEGACY_PREFIX)]),
)

// True for the keys an export writes, under either prefix.
export function isLayerExportKey(key: string): boolean {
	return ALL_KEYS.has(key)
}

// The value of one export field; the `faufil_` key wins when both are present.
export function layerExportValue(
	properties: Record<string, string>,
	field: LayerExportField,
): string | undefined {
	const key = LAYER_EXPORT_KEYS[field]
	return properties[key] ?? properties[key.replace(PREFIX, LEGACY_PREFIX)]
}
