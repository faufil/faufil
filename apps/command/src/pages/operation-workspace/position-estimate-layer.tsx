import type { ExpressionSpecification } from 'maplibre-gl'
import { Layer, Source } from 'react-map-gl/maplibre'

import { useShowPositionEstimate } from '@/lib/position-estimate-preference'

import { PositionEstimateGhostMarker } from './position-estimate-ghost-marker'
import { type PositionEstimatesParams, usePositionEstimates } from './use-position-estimates'

// The Position estimée on the App Coordination map, a child of <MapLibreMap>.
// Its own layers and markers, outside the marker layout: the point fantôme never joins a
// group, « Centrer » or the map framing, and the Moyen's marker, Trace,
// distance and arrival time stay what they were. Nothing in the Rejeu.

// The zone lies under the routes (maquette); MapSourceLayers mounts that layer first.
const ZONE_BEFORE_LAYER_ID = 'poi-assignment-routes-casing-layer'

// A faded estimate, like a faded marker (asset-marker-opacity.ts).
const fadedOr = (faded: number, normal: number): ExpressionSpecification => [
	'case',
	['get', 'faded'],
	faded,
	normal,
]

export interface PositionEstimateLayerProps extends Omit<PositionEstimatesParams, 'enabled'> {
	replayActive: boolean
	cameraBearing: number
	onToggleSelect: (assetId: string) => void
	onHoverAsset?: (assetId: string | null) => void
}

export function PositionEstimateLayer(props: PositionEstimateLayerProps) {
	const { replayActive, assets, selectedAssetIds, hoveredAssetId } = props
	const enabled = useShowPositionEstimate() && !replayActive
	const drawing = usePositionEstimates({ ...props, enabled })
	if (!enabled) return null

	const assetById = new Map(assets.map((asset) => [asset.id, asset]))
	const now = new Date()
	return (
		<>
			<Source id="position-estimate-zones-source" type="geojson" data={drawing.zones}>
				<Layer
					id="position-estimate-zones-fill-layer"
					type="fill"
					beforeId={ZONE_BEFORE_LAYER_ID}
					paint={{ 'fill-color': ['get', 'color'], 'fill-opacity': fadedOr(0.08, 0.2) }}
				/>
				<Layer
					id="position-estimate-zones-line-layer"
					type="line"
					beforeId={ZONE_BEFORE_LAYER_ID}
					paint={{
						'line-color': ['get', 'color'],
						'line-width': 1,
						'line-opacity': fadedOr(0.3, 0.8),
					}}
				/>
			</Source>
			<Source id="position-estimate-lines-source" type="geojson" data={drawing.lines}>
				<Layer
					id="position-estimate-lines-layer"
					type="line"
					layout={{ 'line-cap': 'round' }}
					paint={{
						'line-color': ['get', 'color'],
						'line-width': 2,
						'line-opacity': fadedOr(0.4, 1),
						'line-dasharray': [0.1, 2],
					}}
				/>
			</Source>
			{drawing.ghosts.map((ghost) => {
				const asset = assetById.get(ghost.assetId)
				return (
					<PositionEstimateGhostMarker
						key={ghost.assetId}
						ghost={ghost}
						icon={asset && props.assetTypeById.get(asset.assetTypeId)?.icon}
						color={props.assetColors.get(ghost.assetId) ?? 'var(--muted-foreground)'}
						focused={selectedAssetIds.has(ghost.assetId) || hoveredAssetId === ghost.assetId}
						attenuated={ghost.faded}
						now={now}
						cameraBearing={props.cameraBearing}
						onToggleSelect={props.onToggleSelect}
						onHover={props.onHoverAsset}
					/>
				)
			})}
		</>
	)
}
