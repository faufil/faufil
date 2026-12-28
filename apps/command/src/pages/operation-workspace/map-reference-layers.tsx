import { rasterTileSourceOf } from '@faufil/domain'
import { Layer, Source } from 'react-map-gl/maplibre'

import { MapReferenceImages } from './map-reference-images'
import type { MapReferenceLayerRow } from './use-map-reference-layers'

// One raster <Source>/<Layer> pair per active Calque, ordered
// by the catalog's own sortOrder, then the Images calées, all under every
// operational data layer (§7, kept by useReferenceLayersOrder in
// MapReferenceImages, which knows every raster id) and over the basemap.
//
// One `tiles` URL serves XYZ, WMTS ({z}/{x}/{y}), WMS/ArcGIS ({bbox-epsg-3857}):
// MapLibre only substitutes those tokens. A TMS one ({-y}) is drawn under
// the `tms` scheme (rasterTileSourceOf).
export function MapReferenceLayers({
	operationId,
	layers,
}: { operationId: string; layers: MapReferenceLayerRow[] }) {
	return (
		<>
			{layers.map((layer) => (
				<Source
					key={layer.id}
					id={`map-layer-${layer.id}-source`}
					type="raster"
					{...rasterTileSourceOf(layer.urlTemplate)}
					tileSize={256}
				>
					<Layer
						id={rasterLayerId(layer.id)}
						type="raster"
						paint={{ 'raster-opacity': layer.opacity / 100 }}
					/>
				</Source>
			))}
			<MapReferenceImages
				operationId={operationId}
				tileLayerIds={layers.map((layer) => rasterLayerId(layer.id))}
			/>
		</>
	)
}

const rasterLayerId = (layerId: string) => `map-layer-${layerId}-layer`
