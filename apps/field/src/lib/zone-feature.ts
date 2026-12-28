// Zone rendering, new to the field app (App PC-only until now). Same
// pattern as MapScreen.tsx's own pre-existing GeoJSONSource+fill circles
// (self-accuracy/poi-arrival-zone), and the same fill+line-casing style App
// PC's operation-map.tsx already draws Zones with (`activeZonesGeoJSON`/
// `zones-source` there) — mirrored here rather than reinvented.
//
// The "rows -> styled GeoJSON" transform these layer IDs feed
// (`buildZoneFeatureCollection` et al.) moved to `@faufil/domain`, shared with
// App PC. The layer IDs themselves stay here: App PC declares its Zone
// layers inline in JSX and has no use for named constants.

export const ZONE_SOURCE_ID = 'zone-source'
export const ZONE_FILL_LAYER_ID = 'zone-fill-layer'
export const ZONE_LINE_SOLID_LAYER_ID = 'zone-line-solid-layer'
export const ZONE_LINE_DASHED_LAYER_ID = 'zone-line-dashed-layer'
// The Zone-name label layer (its own source, MapScreen.LabelLayers).
export const ZONE_LABEL_LAYER_ID = 'zone-label-layer'
