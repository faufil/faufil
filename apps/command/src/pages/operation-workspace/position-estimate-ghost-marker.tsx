import { formatAge } from '@faufil/i18n'
import { memo, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { Marker, type MarkerEvent } from 'react-map-gl/maplibre'

import { ICON_COMPONENTS } from '@/components/icon-picker'
import type { AssetTypeRow } from '@/components/type-dialogs'
import { assetMarkerOrientation } from '@/lib/asset-marker'
import type { EstimatedGhost } from '@/lib/position-estimates'

import { resolveAssetMarkerOpacity } from './asset-marker-opacity'
import {
	ASSET_MARKER_TEARDROP_HEIGHT,
	ASSET_MARKER_TEARDROP_PATH,
	ASSET_MARKER_TEARDROP_VIEWBOX,
	ASSET_MARKER_TEARDROP_WIDTH,
} from './asset-marker-view'

// The point fantôme: the Moyen's own shape and icon, white and translucent,
// dashed outline in the status color (maquette 2007-position-estimee). Not draggable, no
// menu: a click selects the Moyen, nothing else. The label says « estimé », never that the
// Moyen is there.
export interface PositionEstimateGhostMarkerProps {
	ghost: EstimatedGhost
	icon: AssetTypeRow['icon'] | undefined
	color: string
	// Hovered or selected, the ghost or its Moyen.
	focused: boolean
	attenuated: boolean
	now: Date
	cameraBearing: number
	onToggleSelect: (assetId: string) => void
	onHover?: (assetId: string | null) => void
}

export const PositionEstimateGhostMarker = memo(function PositionEstimateGhostMarker({
	ghost,
	icon,
	color,
	focused,
	attenuated,
	now,
	cameraBearing,
	onToggleSelect,
	onHover,
}: PositionEstimateGhostMarkerProps) {
	const { t } = useTranslation()
	const TypeIcon = (icon && ICON_COMPONENTS[icon]) ?? ICON_COMPONENTS.Truck
	const orientation = assetMarkerOrientation(ghost.heading, cameraBearing)
	const label = t('workspace.map.positionEstimateLabel', {
		age: formatAge(t, Math.max(0, (now.getTime() - ghost.lastCapturedAt.getTime()) / 1000)),
	})
	const { assetId } = ghost

	const handleClick = useCallback(
		(event: MarkerEvent<MouseEvent>) => {
			event.originalEvent.stopPropagation()
			onToggleSelect(assetId)
		},
		[onToggleSelect, assetId],
	)

	return (
		// Above the route's « ~15 min » pill, which mounts on hover at the route midpoint: under
		// it, the ghost would lose the hover and its label would blink.
		<Marker longitude={ghost.lon} latitude={ghost.lat} onClick={handleClick} style={{ zIndex: 1 }}>
			<button
				type="button"
				data-testid="position-estimate-ghost"
				data-asset-id={assetId}
				aria-label={label}
				className="relative flex cursor-pointer items-center justify-center"
				style={{
					width: ASSET_MARKER_TEARDROP_WIDTH,
					height: ASSET_MARKER_TEARDROP_HEIGHT,
					opacity: resolveAssetMarkerOpacity(attenuated),
				}}
				onContextMenu={(event) => {
					event.preventDefault()
					event.stopPropagation()
				}}
				onMouseEnter={() => onHover?.(assetId)}
				onMouseLeave={() => onHover?.(null)}
			>
				<svg
					viewBox={ASSET_MARKER_TEARDROP_VIEWBOX}
					width={ASSET_MARKER_TEARDROP_WIDTH}
					height={ASSET_MARKER_TEARDROP_HEIGHT}
					style={{ transform: `rotate(${orientation.rotation ?? 0}deg)` }}
					aria-hidden="true"
				>
					<path
						d={ASSET_MARKER_TEARDROP_PATH}
						fill="white"
						fillOpacity={0.75}
						stroke={color}
						strokeWidth={1.5}
						strokeDasharray="2.5 2"
						strokeLinejoin="round"
					/>
				</svg>
				<TypeIcon
					className="pointer-events-none absolute size-3"
					style={{ color, top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }}
				/>
				{focused && (
					<span
						data-testid="position-estimate-ghost-label"
						className="pointer-events-none absolute left-full ml-1 whitespace-nowrap rounded border border-dashed bg-background px-1 text-xs leading-4 text-foreground shadow-sm"
						style={{ borderColor: color }}
					>
						{label}
					</span>
				)}
			</button>
		</Marker>
	)
})
