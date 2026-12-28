import type { MapMouseEvent } from 'maplibre-gl'
import { useEffect, useMemo, useRef } from 'react'
import { Layer, Source, useMap } from 'react-map-gl/maplibre'

import { exposeMapForE2e } from '@/lib/e2e-map-handle'
import { splitByFocus } from '@/lib/layer-tree/calque-focus'
import { featuresBounds, featuresUnder } from '@/lib/layer-tree/map-objects'
import { type ObjectFeature, objectFeatures } from '@/lib/layer-tree/object-features'
import { provideIconImagesOnDemand } from '@/lib/layer-tree/point-icon-image'
import { FIXED_POINT_RADIUS, clickedFeature } from '@/lib/layer-tree/point-size'
import { provideImageOnDemand } from '@/lib/layer-tree/point-square-image'

import { CLICKABLE_OBJECT_LAYERS, ObjectStyleLayers } from './layer-object-style-layers'
import { MapLinkedLayers } from './map-linked-layers'
import { useMapLayerTree } from './use-map-layer-tree'
import { useOptionalOperationWorkspace } from './workspace-context'

// The veil between the dimmed map and the Calque being set; Calques liés
// of that Calque are moved just above it (linked-tiles.tsx).
export const CALQUE_FOCUS_VEIL = 'calque-focus-veil'

// The Objets de calque on the map, with the style they
// inherit: a square for a point, a line with a white edge, a tinted polygon.
// Never a pin, so an Objet is not taken for a POI. Mounted inside the map; it
// reads the same `layer.tree` as the tab, so a change shows on both at once.
// Points are MapLibre layers too (under the Moyens and POI, which are
// DOM markers), so 2 000 of them and their labels stay fluid.
export function MapLayerObjects({ operationId }: { operationId: string }) {
	const { current: map } = useMap()
	const layerWorkspace = useOptionalOperationWorkspace()?.layerWorkspace
	// With the style being typed in a Calque's settings, on this map only.
	const { tree, focusIds } = useMapLayerTree(operationId)
	const overrides = layerWorkspace?.visibilityOverrides
	const selectedId = layerWorkspace?.selectedLayerItemId ?? null
	const selectLayerItem = layerWorkspace?.selectLayerItem
	const frameTarget = layerWorkspace?.frameTarget ?? null
	// The Objet whose shape is being edited is drawn by terra-draw instead.
	const editingShapeId = layerWorkspace?.editingShapeId ?? null
	// A click while tracing a shape places a vertex, it does not select an Objet.
	const drawingRef = useRef(false)
	drawingRef.current = !!(layerWorkspace?.drawTool || editingShapeId)

	const features = useMemo(
		() =>
			tree ? objectFeatures(tree, overrides ?? {}, { selectedId, hiddenId: editingShapeId }) : [],
		[tree, overrides, selectedId, editingShapeId],
	)
	const { rest, focused } = useMemo(
		() => (tree ? splitByFocus(features, tree, focusIds) : { rest: features, focused: [] }),
		[features, tree, focusIds],
	)

	useEffect(() => {
		const mapInstance = map?.getMap()
		if (!mapInstance) return
		exposeMapForE2e(mapInstance)
		// And the icons of the Objets and of the Calques liés alike.
		const stops = [provideImageOnDemand(mapInstance), provideIconImagesOnDemand(mapInstance)]
		return () => {
			for (const stop of stops) stop()
		}
	}, [map])

	// A click on an Objet selects it, and the tab opens the path to its row.
	useEffect(() => {
		const mapInstance = map?.getMap()
		if (!mapInstance || !selectLayerItem) return
		// One map-wide listener, not one per style layer: the layers may not exist
		// yet when this mounts, and a click on nothing simply finds nothing.
		const onClick = (event: MapMouseEvent) => {
			const layers = CLICKABLE_OBJECT_LAYERS.filter((id) => mapInstance.getLayer(id))
			if (drawingRef.current || layers.length === 0) return
			// The smallest point in reach wins, even on a larger disc.
			const hit = clickedFeature(mapInstance, event.point, layers, (feature) =>
				Number(feature.properties?.radius ?? FIXED_POINT_RADIUS),
			)
			const id = hit?.properties?.id
			if (typeof id === 'string') selectLayerItem(id)
		}
		mapInstance.on('click', onClick)
		return () => {
			mapInstance.off('click', onClick)
		}
	}, [map, selectLayerItem])

	// The tab asked to frame a row. Only a new request frames: the tree
	// refetching must not move the camera again.
	// biome-ignore lint/correctness/useExhaustiveDependencies: see above
	useEffect(() => {
		if (!frameTarget || !tree || !map) return
		const bounds = featuresBounds(featuresUnder(tree, frameTarget))
		if (!bounds) return
		const [west, south, east, north] = bounds
		if (west === east && south === north) {
			map.flyTo({ center: [west, south], zoom: 16, duration: 800 })
		} else {
			map.fitBounds([west, south, east, north], { padding: 60, duration: 800 })
		}
	}, [frameTarget, map])

	return (
		<>
			<MapLinkedLayers operationId={operationId} tree={tree} focusIds={focusIds} />
			<Source id="layer-objects-source" type="geojson" data={collection(rest)}>
				<ObjectStyleLayers suffix="" />
			</Source>
			{/* Under the Calque being set, the rest of the map fades (still clickable). */}
			<Layer
				id={CALQUE_FOCUS_VEIL}
				type="background"
				layout={{ visibility: focusIds ? 'visible' : 'none' }}
				paint={{ 'background-color': '#ffffff', 'background-opacity': 0.6 }}
			/>
			<Source id="layer-objects-focus-source" type="geojson" data={collection(focused)}>
				<ObjectStyleLayers suffix="-focus" />
			</Source>
		</>
	)
}

function collection(features: ObjectFeature[]) {
	return { type: 'FeatureCollection' as const, features }
}
