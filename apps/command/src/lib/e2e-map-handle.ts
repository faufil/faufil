import type { Map as MapLibreMap } from 'maplibre-gl'

// Playwright cannot read text drawn on the map canvas. In the dev build
// only (the one the e2e suite runs), the map container carries its MapLibre
// instance, so a spec can ask which labels are rendered.
export function exposeMapForE2e(map: MapLibreMap): void {
	if (import.meta.env.DEV) Object.assign(map.getContainer(), { __maplibre: map })
}
