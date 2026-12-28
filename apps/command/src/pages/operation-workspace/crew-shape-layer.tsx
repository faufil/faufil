import { formatAge } from '@faufil/i18n'
import { Radio, User } from 'lucide-react'
import type { ExpressionSpecification } from 'maplibre-gl'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Layer, type MapRef, Marker, Source } from 'react-map-gl/maplibre'

import { loadCrewDisplay, useCrewDisplay } from '@/lib/crew-display-preference'
import { buildCrewShapesGeoJSON, crewPlacesBounds } from '@/lib/crew-shape'
import { getInitials } from '@/lib/get-initials'
import { cn } from '@/lib/utils'

import type { LivePosition } from './operation-map-types'

// The Forme of each dispersed crew, a child of <MapLibreMap>: a
// line or polygon under the routes, and a round per person. Outside the marker layout:
// the rounds never join a group, and the Moyen's marker stays at the centre.
// Nothing in the Rejeu, nothing in « Point ».

// Under the routes, like the Position estimée zone (MapSourceLayers mounts that layer first).
const SHAPE_BEFORE_LAYER_ID = 'poi-assignment-routes-casing-layer'

const fadedOr = (faded: number, normal: number): ExpressionSpecification => [
	'case',
	['get', 'faded'],
	faded,
	normal,
]

// « Voir sur la carte »: in « Forme », a dispersed crew is framed whole, its centre and every
// place; otherwise the Moyen, as before.
export function centerOnAsset(map: MapRef, position: LivePosition): void {
	const shape = loadCrewDisplay(window.localStorage) === 'shape'
	const bounds = shape ? crewPlacesBounds([...position.places, position]) : null
	if (bounds && position.places.length > 0) {
		map.fitBounds(bounds, { padding: 80, maxZoom: 14, duration: 800 })
		return
	}
	map.flyTo({ center: [position.lon, position.lat], zoom: 14, duration: 800 })
}

export interface CrewShapeLayerProps {
	replayActive: boolean
	positions: Readonly<Record<string, LivePosition | undefined>>
	// The status color of each Moyen, as on its marker.
	assetColors: ReadonlyMap<string, string>
	selectedAssetIds: ReadonlySet<string>
	hoveredAssetId: string | null | undefined
	alarmedAssetIds: ReadonlySet<string>
	filteredOutAssetIds: ReadonlySet<string>
	// A Calque is being edited: everything but the Moyens in Alerte fades.
	dimmed: boolean
	onToggleSelect: (assetId: string) => void
	onHoverAsset?: (assetId: string | null) => void
}

type FocusState = Pick<
	CrewShapeLayerProps,
	'selectedAssetIds' | 'hoveredAssetId' | 'alarmedAssetIds' | 'filteredOutAssetIds' | 'dimmed'
>

// The marker's own rule (map-entity-layers.tsx): the shape fades with its Moyen.
function isFaded(assetId: string, focus: FocusState): boolean {
	const { selectedAssetIds, hoveredAssetId } = focus
	const focused = selectedAssetIds.has(assetId) || hoveredAssetId === assetId
	const hasAnyFocus = selectedAssetIds.size > 0 || (hoveredAssetId ?? null) !== null
	return (
		(hasAnyFocus && !focused) ||
		focus.filteredOutAssetIds.has(assetId) ||
		(focus.dimmed && !focus.alarmedAssetIds.has(assetId))
	)
}

export function CrewShapeLayer(props: CrewShapeLayerProps) {
	const { t } = useTranslation()
	const enabled = useCrewDisplay() === 'shape' && !props.replayActive
	const { positions, assetColors, selectedAssetIds, hoveredAssetId } = props
	const { alarmedAssetIds, filteredOutAssetIds, dimmed } = props
	const crews = useMemo(() => {
		const focus = { selectedAssetIds, hoveredAssetId, alarmedAssetIds, filteredOutAssetIds, dimmed }
		return Object.values(positions).flatMap((position) =>
			position && position.places.length > 0
				? [
						{
							assetId: position.assetId,
							places: position.places,
							color: assetColors.get(position.assetId) ?? 'var(--muted-foreground)',
							faded: isFaded(position.assetId, focus),
						},
					]
				: [],
		)
	}, [
		positions,
		assetColors,
		selectedAssetIds,
		hoveredAssetId,
		alarmedAssetIds,
		filteredOutAssetIds,
		dimmed,
	])
	const shapes = useMemo(() => buildCrewShapesGeoJSON(crews), [crews])
	if (!enabled || crews.length === 0) return null

	const now = Date.now()
	return (
		<>
			<Source id="crew-shapes-source" type="geojson" data={shapes}>
				<Layer
					id="crew-shapes-fill-layer"
					type="fill"
					beforeId={SHAPE_BEFORE_LAYER_ID}
					filter={['==', ['geometry-type'], 'Polygon']}
					paint={{ 'fill-color': ['get', 'color'], 'fill-opacity': fadedOr(0.06, 0.16) }}
				/>
				<Layer
					id="crew-shapes-line-layer"
					type="line"
					beforeId={SHAPE_BEFORE_LAYER_ID}
					paint={{
						'line-color': ['get', 'color'],
						'line-width': 1.5,
						'line-opacity': fadedOr(0.3, 0.9),
					}}
				/>
			</Source>
			{crews.flatMap((crew) =>
				crew.places.map((place) => (
					<Marker
						key={`${crew.assetId}:${place.key}`}
						longitude={place.lon}
						latitude={place.lat}
						anchor="center"
						onClick={(event) => {
							event.originalEvent.stopPropagation()
							props.onToggleSelect(crew.assetId)
						}}
					>
						<div
							// The Marker centres this box on the place: only the round is in it, the
							// « Vu il y a… » hangs beside it.
							className="relative"
							style={{ opacity: crew.faded ? 0.4 : 1 }}
							onMouseEnter={() => props.onHoverAsset?.(crew.assetId)}
							onMouseLeave={() => props.onHoverAsset?.(null)}
						>
							<span
								data-testid="crew-place"
								title={place.name ?? undefined}
								className={cn(
									'flex size-7 cursor-pointer items-center justify-center rounded-full border-2 bg-white text-[11px] font-semibold',
									place.muted && 'border-dashed',
								)}
								style={{ borderColor: crew.color, color: crew.color }}
							>
								{place.kind === 'tracker' ? (
									<Radio className="size-3.5" aria-hidden />
								) : place.name ? (
									getInitials(place.name)
								) : (
									// A deleted account: a person, with no name left to show.
									<User className="size-3.5" aria-hidden />
								)}
							</span>
							{place.muted && (
								<span className="absolute top-1/2 left-full ml-1 -translate-y-1/2 whitespace-nowrap rounded bg-popover px-1.5 py-0.5 text-xs text-popover-foreground shadow-sm">
									{t('workspace.map.crewPlaceSeen', {
										// A string on the wire: no tRPC transformer.
										age: formatAge(
											t,
											Math.max(0, (now - new Date(place.capturedAt).getTime()) / 1000),
										),
									})}
								</span>
							)}
						</div>
					</Marker>
				)),
			)}
		</>
	)
}
