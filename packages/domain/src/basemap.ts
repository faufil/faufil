// The curated basemap list: eight choices, same ids,
// same order, in both apps — `operation-map.tsx` and `MapScreen.tsx` declared
// this verbatim, down to the array shape, and only differed in their i18n key
// namespace (`workspace.map.*` on App PC, `field.map.*` on App Terrain).
//
// Deliberately NOT folded into `map-styles.ts` — that catalog stays per-app
// on purpose (App PC resolves style URLs at build
// time, App Terrain derives them from the chosen server profile at runtime).
// This is only the id/label pairing the basemap picker renders, decoupled
// from how each id resolves to an actual style.
export type BasemapId =
	| 'streets'
	| 'positron'
	| 'dark'
	| 'satellite'
	| 'topo'
	| 'ign-plan'
	| 'ign-ortho'
	| 'hot'

export interface BasemapOption {
	id: BasemapId
	labelKey: string
}

export function buildBasemapOptions(i18nNamespacePrefix: string): BasemapOption[] {
	return [
		{ id: 'streets', labelKey: `${i18nNamespacePrefix}.basemapStreets` },
		{ id: 'positron', labelKey: `${i18nNamespacePrefix}.basemapPositron` },
		{ id: 'dark', labelKey: `${i18nNamespacePrefix}.basemapDark` },
		{ id: 'satellite', labelKey: `${i18nNamespacePrefix}.basemapSatellite` },
		{ id: 'topo', labelKey: `${i18nNamespacePrefix}.basemapTopo` },
		{ id: 'ign-plan', labelKey: `${i18nNamespacePrefix}.basemapIgnPlan` },
		{ id: 'ign-ortho', labelKey: `${i18nNamespacePrefix}.basemapIgnOrtho` },
		{ id: 'hot', labelKey: `${i18nNamespacePrefix}.basemapHot` },
	]
}
