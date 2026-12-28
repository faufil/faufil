// The service type a raster Calque's tile address reads as, next to its
// source in the layer list (design 2a: "{{sourceLabel}} · WMS"). These are the
// protocol names, the same in every language.

export type MapLayerKind = 'WMS' | 'TMS' | 'ArcGIS' | 'WMTS' | 'XYZ'

const ARCGIS_EXPORT = /\/(MapServer|ImageServer)\/export(Image)?\?/i

export function formatLayerKind(urlTemplate: string): MapLayerKind {
	const upper = urlTemplate.toUpperCase()
	// Every Géoplateforme WMTS template carries the tile matrix parameters.
	if (upper.includes('TILEMATRIX')) return 'WMTS'
	if (ARCGIS_EXPORT.test(urlTemplate)) return 'ArcGIS'
	if (upper.includes('SERVICE=WMS') || upper.includes('REQUEST=GETMAP')) return 'WMS'
	if (urlTemplate.includes('{-y}')) return 'TMS'
	return 'XYZ'
}
