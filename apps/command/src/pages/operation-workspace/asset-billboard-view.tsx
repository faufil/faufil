import { memo } from 'react'

import { ICON_COMPONENTS } from '@/components/icon-picker'
import type { AssetTypeRow } from '@/components/type-dialogs'
import {
	BILLBOARD_ICON_PX,
	BILLBOARD_LABEL_HEIGHT_PX,
	BILLBOARD_MAX_STEPS,
	BILLBOARD_RING_PX,
	type BillboardPlacement,
	billboardStemHeight,
} from '@/lib/asset-billboard-layout'
import { NO_MARKER_BADGES } from '@/lib/asset-marker-badges'
import { truncateMarkerLabel } from '@/lib/marker-label'
import { cn } from '@/lib/utils'

import { AssetMarkerBadgesView } from './asset-marker-badges-view'
import { resolveAssetMarkerOpacity } from './asset-marker-opacity'
import type { AssetMarkerViewProps } from './asset-marker-view'
import { MapMarker } from './map-marker'
import { useAssetMarkerName } from './use-asset-marker-name'
import { useAssetMarkerPointer } from './use-asset-marker-pointer'

export type AssetBillboardViewProps = Omit<
	AssetMarkerViewProps,
	'labelPlacement' | 'spiderfyAnchor' | 'spiderfyOffset' | 'cameraBearing' | 'onDragEnd'
> & { placement: BillboardPlacement | undefined }

const LONE: BillboardPlacement = { step: 0, iconOnly: false }

// A Moyen in 3D: a ring on the ground at its exact position, a stem, and a label
// with the Type icon and the name. Two markers on the same point: the ground one lies on
// the map (`pitchAlignment`/`rotationAlignment` `map`), so the heading arrow follows the
// map's rotation and tilt; the other stands upright and carries the stem and the label.
// The label is the one button (keyboard, screen reader); the ring takes the mouse too.
export const AssetBillboardView = memo(function AssetBillboardView(props: AssetBillboardViewProps) {
	const { position, asset, status, selected, alarmed, pendingPosition, attenuated, hovered } = props
	const { onHover } = props
	const badges = props.badges ?? NO_MARKER_BADGES
	const placement = props.placement ?? LONE
	// Names hidden: icon only, unless hovered or selected. The layout may also leave no room.
	const named = !placement.iconOnly && (props.showLabel || hovered || selected)
	const markerName = useAssetMarkerName()
	const fill = status?.color ?? 'var(--muted-foreground)'
	const focus = selected ? 'var(--ring)' : hovered ? 'var(--primary)' : null
	const opacity = resolveAssetMarkerOpacity(attenuated)
	const { handleClick, handleContextMenu } = useAssetMarkerPointer(position.assetId, props)
	// Both markers stand on the same point (a pending drag first, as in 2D).
	const onPoint = {
		alarmed,
		longitude: pendingPosition?.lon ?? position.lon,
		latitude: pendingPosition?.lat ?? position.lat,
		onClick: handleClick,
	}
	const pointer = {
		onContextMenu: handleContextMenu,
		onMouseEnter: () => onHover?.(position.assetId),
		onMouseLeave: () => onHover?.(null),
	}
	const stem = billboardStemHeight(placement.step)
	// Lower labels over the stems that rise behind them; the focused Moyen above all.
	const zIndex = (focus ? BILLBOARD_MAX_STEPS + 2 : 1) + BILLBOARD_MAX_STEPS - placement.step

	return (
		<>
			<MapMarker {...onPoint} pitchAlignment="map" rotationAlignment="map">
				<div
					data-testid="asset-billboard-ring"
					data-asset-id={position.assetId}
					aria-hidden="true"
					className="relative cursor-pointer"
					style={{ width: BILLBOARD_RING_PX, height: BILLBOARD_RING_PX, opacity }}
					{...pointer}
				>
					{alarmed && <AlarmWaves />}
					<GroundRing
						fill={fill}
						focus={focus}
						dashed={badges.stale !== null}
						heading={position.heading}
					/>
				</div>
			</MapMarker>
			<MapMarker {...onPoint} anchor="bottom" style={{ zIndex }}>
				{/* Zero width: the marker's bottom centre is the stem's foot, the ring's centre. */}
				<div className="pointer-events-none relative w-0" style={{ height: stem, opacity }}>
					<span
						data-testid="asset-billboard-stem"
						aria-hidden="true"
						className="absolute bottom-0 w-[3px] border-x border-white"
						style={{ left: -1.5, height: stem, backgroundColor: fill }}
					/>
					<button
						type="button"
						data-testid="asset-marker"
						data-asset-id={position.assetId}
						title={asset?.name}
						className={cn(
							'pointer-events-auto absolute bottom-full flex cursor-pointer items-stretch whitespace-nowrap rounded border-[1.5px] bg-background shadow-sm transition-transform',
							props.isPulsing && 'scale-125',
						)}
						style={{
							left: -BILLBOARD_ICON_PX / 2,
							height: BILLBOARD_LABEL_HEIGHT_PX,
							borderColor: fill,
							outline: focus ? `2px solid ${focus}` : undefined,
							outlineOffset: 1,
						}}
						{...pointer}
					>
						<TypeSquare icon={props.assetType?.icon} fill={fill} />
						{asset && named && (
							<span
								data-testid="asset-marker-label"
								className="flex items-center px-1.5 text-xs font-semibold text-foreground"
							>
								{truncateMarkerLabel(markerName(asset.name, position))}
							</span>
						)}
						<span className="pointer-events-none absolute -top-2 -right-2 flex gap-0.5">
							<AssetMarkerBadgesView badges={badges} row />
						</span>
					</button>
				</div>
			</MapMarker>
		</>
	)
})

function TypeSquare({ icon, fill }: { icon: AssetTypeRow['icon'] | undefined; fill: string }) {
	const TypeIcon = (icon && ICON_COMPONENTS[icon]) ?? ICON_COMPONENTS.Truck
	return (
		<span
			className="-m-[1.5px] flex shrink-0 items-center justify-center rounded"
			style={{ width: BILLBOARD_ICON_PX, backgroundColor: fill }}
		>
			<TypeIcon className="size-3.5 text-white" aria-hidden="true" />
		</span>
	)
}

// The ring in the status colour with its white edge (dashed for an old position), the
// focus contour, and the heading arrow flat on the ground. No heading, no arrow.
type RingProps = { fill: string; focus: string | null; dashed: boolean; heading: number | null }
export function GroundRing({ fill, focus, dashed, heading }: RingProps) {
	const dash = dashed ? '3 2.5' : undefined
	const half = BILLBOARD_RING_PX / 2
	return (
		<svg
			viewBox={`${-half} ${-half} ${BILLBOARD_RING_PX} ${BILLBOARD_RING_PX}`}
			width={BILLBOARD_RING_PX}
			height={BILLBOARD_RING_PX}
			overflow="visible"
			aria-hidden="true"
		>
			{focus && <circle r={9.5} fill="none" stroke={focus} strokeWidth={2} />}
			<circle r={6} fill="none" stroke="white" strokeWidth={5} strokeDasharray={dash} />
			<circle r={6} fill="none" stroke={fill} strokeWidth={3} strokeDasharray={dash} />
			<circle r={2} fill={fill} />
			{heading != null && (
				<path
					data-testid="asset-billboard-heading"
					d="M -4.5 -9.5 L 0 -17 L 4.5 -9.5 Z"
					fill={fill}
					stroke="white"
					strokeWidth={1}
					strokeLinejoin="round"
					transform={`rotate(${heading})`}
				/>
			)}
		</svg>
	)
}

// Red waves on the ground around a Moyen in Alerte, still when the system asks for less motion.
function AlarmWaves() {
	return (
		<span
			data-testid="asset-billboard-alarm-waves"
			className="pointer-events-none absolute inset-0 flex items-center justify-center"
		>
			{[36, 56].map((size) => (
				<span
					key={size}
					className="absolute rounded-full border-2 border-destructive/60 motion-safe:animate-ping"
					style={{ width: size, height: size, animationDuration: '2s' }}
				/>
			))}
		</span>
	)
}
