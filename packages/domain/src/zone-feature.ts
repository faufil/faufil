import type { Feature, FeatureCollection, Polygon } from 'geojson'

import type { ZoneGeometry } from './zone'
import type { ZoneStrokeStyle } from './zone-type'

// Promoted from App Terrain's `lib/zone-feature.ts` (App PC's own
// `operation-map-geometry.ts` computed the same thing a second time,
// `buildActiveZonesGeoJSON`). The map-layer IDs stay app-side (App PC's
// layers are declared inline in JSX, it has no use for them); only the pure
// "Zone rows -> styled GeoJSON" transform lives here.

export interface ZoneFeatureProperties {
	zoneId: string
	// Rendered as the Zone's on-map label (symbol layer `text-field`)
	// on App Terrain; unused by App PC's own zone layers.
	name: string
	strokeColor: string
	strokeWidth: number
	strokeStyle: ZoneStrokeStyle
	fillColor: string
}

// Narrow input shapes (not the full `Zone`/`ZoneType` domain types): a tRPC
// query result's `z.date()` fields arrive client-side as ISO strings, not
// `Date` (tRPC has no superjson transformer configured), so the full domain
// types would claim `Date` and mismatch what these functions are actually
// given. Define only the fields actually used.
export interface ZoneInput {
	id: string
	name: string
	zoneTypeId: string
	geometry: ZoneGeometry
}

export interface ZoneTypeInput {
	strokeColor: string
	strokeWidth: number
	strokeStyle: ZoneStrokeStyle
	fillColor: string | null
}

// Callers filter to `status === 'actif'` (and, on App PC, exclude the Zone
// currently being edited) before calling this — `zone.list` itself has no
// server-side status filter, and neither concern belongs in a pure styling
// transform shared by two apps with different editing UIs.
export function buildZoneFeatureCollection(
	zones: ZoneInput[],
	zoneTypeById: Map<string, ZoneTypeInput>,
): FeatureCollection<Polygon, ZoneFeatureProperties> {
	const features: Feature<Polygon, ZoneFeatureProperties>[] = zones.map((zone) => {
		const zoneType = zoneTypeById.get(zone.zoneTypeId)
		return {
			type: 'Feature',
			geometry: zone.geometry,
			properties: {
				zoneId: zone.id,
				name: zone.name,
				strokeColor: zoneType?.strokeColor ?? '#000000',
				strokeWidth: zoneType?.strokeWidth ?? 2,
				strokeStyle: zoneType?.strokeStyle ?? 'solid',
				fillColor: zoneType?.fillColor ?? 'transparent',
			},
		}
	})
	return { type: 'FeatureCollection', features }
}
