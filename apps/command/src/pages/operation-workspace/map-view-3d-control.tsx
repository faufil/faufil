import { LoaderCircle, Mountain, RotateCcw, RotateCw } from 'lucide-react'
import type { IControl } from 'maplibre-gl'
import { useId } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { NavigationControl, useControl, useMap } from 'react-map-gl/maplibre'

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { TERRAIN_EXAGGERATIONS, isTerrainExaggeration } from '@/lib/map-terrain'
import { type RotationDirection, nextBearing } from '@/lib/map-terrain-view'
import { cn } from '@/lib/utils'

import type { MapTerrain } from './use-map-terrain'

const MAX_EXAGGERATION = TERRAIN_EXAGGERATIONS[TERRAIN_EXAGGERATIONS.length - 1]
const GROUP =
	'flex flex-col overflow-hidden rounded-[10px] bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10'
const GROUP_BUTTON =
	'flex size-9 items-center justify-center hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring'

/** The « 3D » button, and once in 3D the rotation and the relief. Only the view, no MapLibre. */
export function MapView3dButtons({
	terrain,
	onRotate,
}: {
	terrain: MapTerrain
	onRotate: (direction: RotationDirection) => void
}) {
	const { t, i18n } = useTranslation()
	const sliderId = useId()
	const active = terrain.enabled && !terrain.loading
	const factor = new Intl.NumberFormat(i18n.language).format(terrain.exaggeration)
	return (
		<div className="flex flex-col gap-2">
			<button
				type="button"
				aria-label={t('workspace.map.terrain.view')}
				title={t('workspace.map.terrain.view')}
				aria-pressed={active}
				aria-busy={terrain.loading}
				data-testid="map-3d-toggle"
				onClick={() => terrain.setEnabled(!terrain.enabled)}
				className={cn(
					'flex size-9 items-center justify-center rounded-[10px] font-heading text-sm font-semibold shadow-md ring-1 ring-foreground/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
					active
						? 'bg-primary text-primary-foreground hover:bg-primary/90'
						: 'bg-popover text-popover-foreground hover:bg-accent',
				)}
			>
				{terrain.loading ? (
					<LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
				) : (
					t('workspace.map.terrain.toggle')
				)}
			</button>
			{active && (
				<div className={cn(GROUP, 'divide-y divide-border')}>
					<button
						type="button"
						aria-label={t('workspace.map.terrain.rotateLeft')}
						title={t('workspace.map.terrain.rotateLeft')}
						onClick={() => onRotate('left')}
						className={GROUP_BUTTON}
					>
						<RotateCcw aria-hidden className="size-4" />
					</button>
					<button
						type="button"
						aria-label={t('workspace.map.terrain.rotateRight')}
						title={t('workspace.map.terrain.rotateRight')}
						onClick={() => onRotate('right')}
						className={GROUP_BUTTON}
					>
						<RotateCw aria-hidden className="size-4" />
					</button>
					<Popover>
						<PopoverTrigger asChild>
							<button
								type="button"
								aria-label={t('workspace.map.terrain.adjustRelief')}
								title={t('workspace.map.terrain.adjustRelief')}
								className={cn(GROUP_BUTTON, 'data-[state=open]:bg-accent')}
							>
								<Mountain aria-hidden className="size-4" />
							</button>
						</PopoverTrigger>
						<PopoverContent
							side="left"
							align="end"
							sideOffset={8}
							className="flex w-56 flex-col gap-3"
						>
							<label htmlFor={sliderId} className="flex justify-between text-sm">
								<span>{t('workspace.map.terrain.relief')}</span>
								<span className="font-semibold">×{factor}</span>
							</label>
							<input
								id={sliderId}
								type="range"
								className="w-full accent-primary"
								min={TERRAIN_EXAGGERATIONS[0]}
								max={MAX_EXAGGERATION}
								step={0.5}
								value={terrain.exaggeration}
								aria-valuetext={`×${factor}`}
								onChange={(event) => {
									const value = Number(event.target.value)
									if (isTerrainExaggeration(value)) terrain.setExaggeration(value)
								}}
							/>
						</PopoverContent>
					</Popover>
				</div>
			)}
		</div>
	)
}

// A MapLibre control that only lends its place in the top-right column to React.
class PortalControl implements IControl {
	readonly container = document.createElement('div')
	onAdd() {
		this.container.className = 'maplibregl-ctrl'
		return this.container
	}
	onRemove() {
		this.container.remove()
	}
}

function MapView3dControl({ terrain }: { terrain: MapTerrain }) {
	const { current: map } = useMap()
	const control = useControl(() => new PortalControl(), { position: 'top-right' })
	const rotate = (direction: RotationDirection) => {
		if (map) map.easeTo({ bearing: nextBearing(map.getBearing(), direction) })
	}
	return createPortal(<MapView3dButtons terrain={terrain} onRotate={rotate} />, control.container)
}

/** On the desktop, top right of the map: zoom, the compass (north up, the 3D view kept), 3D. */
export function DesktopMapControls({ terrain }: { terrain: MapTerrain }) {
	return (
		<>
			<NavigationControl showCompass={false} />
			<NavigationControl showZoom={false} />
			{terrain.available && <MapView3dControl terrain={terrain} />}
		</>
	)
}
