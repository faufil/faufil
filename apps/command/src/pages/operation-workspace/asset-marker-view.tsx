import { memo, useCallback } from 'react'
import type { MarkerDragEvent } from 'react-map-gl/maplibre'

import { ICON_COMPONENTS } from '@/components/icon-picker'
import type { AssetTypeRow } from '@/components/type-dialogs'
import type { LabelPlacement } from '@/lib/asset-label-layout'
import { assetMarkerOrientation } from '@/lib/asset-marker'
import { type AssetMarkerBadges, NO_MARKER_BADGES } from '@/lib/asset-marker-badges'
import { getPresenceTier } from '@/lib/presence'
import { cn } from '@/lib/utils'

import { AssetMarkerBadgesView, AssetMarkerLabel, useMeasured } from './asset-marker-badges-view'
import { resolveAssetMarkerOpacity } from './asset-marker-opacity'
import { MapMarker, markerAccessibleName } from './map-marker'
import type { AssetRow, AssetStatusRow, LivePosition } from './operation-map-types'
import { useAssetMarkerName } from './use-asset-marker-name'
import { useAssetMarkerPointer } from './use-asset-marker-pointer'
import type { AssetContextMenuState, GroupContextMenuState } from './use-map-context-menus'

// react-map-gl's Marker calls `setLngLat` on every render whose props differ, snapping a
// marker mid-drag back to its last React-known spot. React.memo only skips a render if
// every prop is stable, so this is one memoized component per marker with useCallback'd
// handlers: an unrelated Asset's live update no longer re-renders (and snaps) this one.
export interface AssetMarkerViewProps {
	position: LivePosition
	asset: AssetRow | undefined
	status: AssetStatusRow | undefined
	assetType: AssetTypeRow | undefined
	selected: boolean
	// Unread, stale position and Sortie en solo (or open Alerte) badges.
	badges?: AssetMarkerBadges
	isPulsing: boolean
	// An open Alerte keeps the marker opaque when a ridge hides it in 3D.
	alarmed?: boolean
	canManage: boolean
	// Not persisted directly — a pending drag (unconfirmed) overrides the marker's
	// rendered position without touching the real `position` prop.
	pendingPosition: { lat: number; lon: number } | undefined
	onToggleSelect: (assetId: string) => void
	onDragEnd: (assetId: string, lat: number, lon: number) => void
	onOpenAssetMenu: (state: AssetContextMenuState) => void
	onOpenGroupMenu: (state: GroupContextMenuState) => void
	onClosePoiMenu: () => void
	attenuated?: boolean
	hovered?: boolean
	onHover?: (assetId: string | null) => void
	// "afficher les noms des Moyens" toggle, on by default.
	showLabel: boolean
	// Replaying a past instant: skip the live "perdu de vue" staleness
	// styling (getPresenceTier compares to *now*, which would mark every historical
	// position stale) — a replayed marker is a snapshot, not a freshness signal.
	replay?: boolean
	// When this marker is part of a fanned-out (spiderfied) pile, anchor it
	// at the cluster centroid and shift it by a pixel `offset`, so co-located moyens spread
	// into a legible ring (not a spiral) while each stays clickable. Both
	// unset for a lone marker, which renders at its own coordinate exactly as before.
	//
	// Dragging a permanently-offset marker must still write the real
	// dropped coordinate, never one skewed by `offset`. Verified against maplibre-gl's own
	// Marker implementation (5.24.0, `_addDragHandler`/`_onMove`): the render-time offset is
	// baked into `_pos` (`_pos = project(lngLat) + offset`), and `_addDragHandler` computes
	// `positionDelta = (pointerDownPoint - _pos) + offset`, which cancels that same offset
	// back out — so the `dragend` event's `lngLat` already tracks "the anchor's original
	// position, translated by exactly how far the mouse moved," independent of `offset`.
	// `handleDragEnd` below therefore forwards `event.lngLat` verbatim — do not re-derive it
	// from `spiderfyOffset`, that would double-correct an already-correct value.
	spiderfyAnchor?: { lat: number; lon: number }
	spiderfyOffset?: [number, number]
	// The map's own compass bearing, so the triangle's nose rotation stays
	// screen-relative (decision 4) instead of lying the moment the operator rotates
	// the map.
	cameraBearing: number
	// Déconfliction des noms : décalage px calculé par `layoutMarkerLabels` pour que deux
	// Moyens voisins n'écrivent pas leurs noms l'un sur l'autre. `undefined` = aucune place
	// libre trouvée, l'étiquette n'est pas rendue (le nom reste lisible au survol, qui est
	// prioritaire dans la mise en page).
	labelPlacement?: LabelPlacement
}

// L'ancien triangle isocèle plein se lisait lourd et « grossier » sur la carte : trois
// arêtes droites, une grande masse colorée, un picto décentré pour compenser le vide du
// nez. La forme est maintenant une goutte = *exactement* la pastille ronde du marqueur
// sans cap (rayon ASSET_MARKER_TEARDROP_RADIUS), prolongée d'un nez arrondi. Les deux
// marqueurs restent donc frères, et seul le nez porte l'information de direction.
//
// Géométrie (repère du viewBox, y vers le bas) : ventre centré en
// (WIDTH/2, HEIGHT/2), rayon R ; pointe sur l'axe à TIP_Y. Les deux flancs sont les
// tangentes menées de la pointe au cercle, donc le raccord ventre/flanc est lisse par
// construction — pas de cassure à masquer au `strokeLinejoin`. Points de tangence,
// pour d = distance pointe→centre : y = -R²/d et x = ±sqrt(R² - y²) (relatifs au
// centre). Le nez lui-même est arrondi par une quadratique passant par la pointe.
//
// Le ventre est centré dans la boîte (et pas la forme entière) : `Marker` ancre
// l'élément par son centre et la rotation CSS tourne autour de ce même centre, donc
// centre du ventre = centre de la boîte = position réelle du Moyen. Le vide sous le
// ventre (HEIGHT - centre - R) est le miroir du nez ; c'est ce qui paie cette égalité.
export const ASSET_MARKER_TEARDROP_WIDTH = 24
export const ASSET_MARKER_TEARDROP_HEIGHT = 34
export const ASSET_MARKER_TEARDROP_RADIUS = 10.5
export const ASSET_MARKER_TEARDROP_VIEWBOX = `0 0 ${ASSET_MARKER_TEARDROP_WIDTH} ${ASSET_MARKER_TEARDROP_HEIGHT}`
// Ventre (12, 17) r 10.5, pointe (12, 1.5) : tangences (19.72, 9.89) et (4.28, 9.89),
// nez arrondi entre (10.31, 3.34) et (13.69, 3.34). `A ... 1 1` = grand arc, sens
// horaire à l'écran (droite -> bas -> gauche), soit tout le ventre sauf le nez.
export const ASSET_MARKER_TEARDROP_PATH =
	'M 10.31 3.34 Q 12 1.5 13.69 3.34 L 19.72 9.89 A 10.5 10.5 0 1 1 4.28 9.89 Z'
// Le picto revient au centre optique *et* géométrique : le ventre est un disque, son
// centre est celui de la boîte. Plus de pourcentage réglé à la main comme au temps du
// triangle, d'où l'absence de constante ici — c'est `top/left: 50%`.

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: rendu historique (forme, halo, étiquette), aucune règle à extraire
export const AssetMarkerView = memo(function AssetMarkerView({
	position,
	asset,
	status,
	assetType,
	selected,
	badges = NO_MARKER_BADGES,
	isPulsing,
	alarmed,
	canManage,
	pendingPosition,
	onToggleSelect,
	onDragEnd,
	onOpenAssetMenu,
	onOpenGroupMenu,
	onClosePoiMenu,
	attenuated,
	hovered,
	onHover,
	showLabel,
	replay,
	spiderfyAnchor,
	spiderfyOffset,
	cameraBearing,
	labelPlacement,
}: AssetMarkerViewProps) {
	const tier = replay ? 'live' : getPresenceTier(position.lastCapturedAt)
	const markerName = useAssetMarkerName()
	const measured = useMeasured(position.assetId)
	// An unrecognized icon key (down-level app version, see @faufil/domain's
	// icon.ts) must fall back the same as a missing Type, never render `undefined`
	// — the previous ternary here only covered the latter.
	const TypeIcon = (assetType && ICON_COMPONENTS[assetType.icon]) ?? ICON_COMPONENTS.Truck
	const orientation = assetMarkerOrientation(position.heading, cameraBearing)
	const fillColor = status?.color ?? 'var(--muted-foreground)'

	const handleDragEnd = useCallback(
		(event: MarkerDragEvent) => {
			onDragEnd(position.assetId, event.lngLat.lat, event.lngLat.lng)
		},
		[onDragEnd, position.assetId],
	)

	const { handleClick, handleContextMenu } = useAssetMarkerPointer(position.assetId, {
		...{ asset, selected, onToggleSelect, onOpenAssetMenu, onOpenGroupMenu, onClosePoiMenu },
	})

	return (
		<MapMarker
			alarmed={alarmed}
			// A pending drag wins; then the spiderfy anchor (fanned pile); then the marker's
			// own coordinate. `offset` shifts the fanned marker in screen pixels around the
			// shared anchor so the pile spreads out — no effect when unset.
			longitude={pendingPosition?.lon ?? spiderfyAnchor?.lon ?? position.lon}
			latitude={pendingPosition?.lat ?? spiderfyAnchor?.lat ?? position.lat}
			offset={spiderfyOffset}
			draggable={canManage}
			onDragEnd={handleDragEnd}
			onClick={handleClick}
		>
			<button
				type="button"
				data-testid="asset-marker"
				data-asset-id={position.assetId}
				// L'étiquette est sortie du flux (`absolute`, ci-dessous) : la boîte du bouton se
				// réduit à la pastille, donc le marqueur est ancré sur la position réelle du Moyen
				// et ne se décale plus verticalement selon que le nom est affiché ou non.
				className={cn(
					'relative flex flex-col items-center',
					canManage ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
				)}
				style={{ opacity: resolveAssetMarkerOpacity(attenuated) }}
				title={asset?.name}
				aria-label={asset ? markerAccessibleName(asset.name, assetType?.name) : undefined}
				onContextMenu={handleContextMenu}
				onMouseEnter={() => onHover?.(position.assetId)}
				onMouseLeave={() => onHover?.(null)}
			>
				{/* Le zoom à la localisation (le survol, lui, est rendu par le contour
				    SVG de la forme) porte sur la pastille seule : appliqué au bouton, il
				    déplacerait aussi l'étiquette déconflictée de son décalage calculé. */}
				<span className={cn('relative flex transition-transform', isPulsing && 'scale-125')}>
					{orientation.shape === 'teardrop' ? (
						<span
							className="relative flex items-center justify-center"
							style={{ width: ASSET_MARKER_TEARDROP_WIDTH, height: ASSET_MARKER_TEARDROP_HEIGHT }}
						>
							{/* Decision 6 — the stale pulse stays circular behind the shape rather
							    than tracing its outline, same visual as the halo the circle marker
							    already has. Calé sur le ventre (centre de la boîte, diamètre 2R),
							    pas sur la boîte entière, sinon le halo déborde côté nez. */}
							{tier === 'stale' && (
								<span
									aria-hidden="true"
									className="pulse-ring text-destructive absolute rounded-full"
									style={{
										width: ASSET_MARKER_TEARDROP_RADIUS * 2,
										height: ASSET_MARKER_TEARDROP_RADIUS * 2,
									}}
								/>
							)}
							<svg
								viewBox={ASSET_MARKER_TEARDROP_VIEWBOX}
								width={ASSET_MARKER_TEARDROP_WIDTH}
								height={ASSET_MARKER_TEARDROP_HEIGHT}
								className="drop-shadow-sm"
								style={{
									transform: `rotate(${orientation.rotation}deg)`,
									transition: 'transform 200ms ease-out',
								}}
								aria-hidden="true"
							>
								{/* Decision 6 — selection/hover render as the shape's own SVG
								    contour (a Tailwind `ring` doesn't follow this outline) instead
								    of the circle's ring-* classes. Contour à 1.5px au repos (2 sur
								    le triangle) : la goutte n'a plus d'angle vif à adoucir, un
								    liseré fin suffit à la détacher du fond de carte. */}
								<path
									d={ASSET_MARKER_TEARDROP_PATH}
									fill={fillColor}
									stroke={selected ? 'var(--ring)' : hovered ? 'var(--primary)' : 'white'}
									strokeWidth={selected || hovered ? 2.5 : 1.5}
									strokeLinejoin="round"
									strokeLinecap="round"
								/>
							</svg>
							{/* Decision 2 — only the shape rotates; the pictogram itself never
							    does (rotating it once laid the truck on its side). Centré dans le
							    ventre, qui est aussi le centre de la boîte. `size-3` et pas
							    `size-3.5` : le ventre (21px) est un peu plus petit que la pastille
							    ronde (24px), un picto de 14px y touchait presque le liseré. */}
							<TypeIcon
								className="pointer-events-none absolute size-3 text-white"
								style={{
									top: '50%',
									left: '50%',
									transform: 'translate(-50%, -50%)',
								}}
							/>
						</span>
					) : (
						<span
							className={cn(
								'flex size-6 items-center justify-center rounded-full border-2 border-white shadow',
								selected && 'ring-2 ring-ring ring-offset-1',
								hovered && 'ring-2 ring-primary ring-offset-1',
								tier === 'stale' && 'pulse-ring text-destructive',
							)}
							style={{ backgroundColor: fillColor }}
						>
							<TypeIcon className="size-3.5 text-white" />
						</span>
					)}
					<AssetMarkerBadgesView badges={badges} />
				</span>
				{/* "Afficher les noms des Moyens" off, the name shows on hover (`hovered`,
				    synced with the Teams panel, never saved); on, `showLabel` keeps it up, no flicker.
				    A time toward « Mesurer »'s target shows it too. */}
				{(showLabel || hovered || measured) && labelPlacement && asset && (
					<AssetMarkerLabel
						name={markerName(asset.name, position)}
						measured={measured}
						color={fillColor}
						placement={labelPlacement}
					/>
				)}
			</button>
		</MapMarker>
	)
})
