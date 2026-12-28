// The eight colors a Calque can take. None is the blue of the
// assignment routes nor the red of danger, so a Calque object is never taken
// for either. `labelKey` is the suffix of `workspace.layersPanel.colors.*`.
export const LAYER_PALETTE = [
	{ value: '#6d4bb0', labelKey: 'violet' },
	{ value: '#9a5b0f', labelKey: 'ocre' },
	{ value: '#0f766e', labelKey: 'teal' },
	{ value: '#a8326e', labelKey: 'prune' },
	{ value: '#4b4540', labelKey: 'graphite' },
	{ value: '#2f6b3a', labelKey: 'forest' },
	{ value: '#7c6a0a', labelKey: 'olive' },
	{ value: '#8b5e83', labelKey: 'mauve' },
] as const

export type LayerPaletteKey = (typeof LAYER_PALETTE)[number]['labelKey']

// A class of an attribute can also be red or blue, but only
// when picked by hand: they come last in the choice and are never given out.
export const CLASS_COLOR_CHOICES = [
	...LAYER_PALETTE,
	{ value: '#dc2626', labelKey: 'red' },
	{ value: '#2563eb', labelKey: 'blue' },
] as const

// « Autres » : a neutral grey, outside the palette so no class shares it.
export const OTHER_CLASS_COLOR = '#a8a29e'
