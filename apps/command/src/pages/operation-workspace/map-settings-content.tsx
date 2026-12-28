import { buildBasemapOptions, isThirdPartyBasemap } from '@faufil/domain'
import type { Dispatch, SetStateAction } from 'react'
import { useTranslation } from 'react-i18next'

import { HAS_INSTANCE_STYLE } from '@/lib/default-map-style'
import {
	TRAIL_WINDOW_MINUTES,
	type TrailSmoothingStepMinutes,
	type TrailWindowMinutes,
	formatTrailWindowLabel,
	persistMapStyleId,
	persistShowAssetLabels,
	persistShowPoiLabels,
	persistTrailSmoothingStepMinutes,
	persistTrailWindowMinutes,
} from '@/lib/map-preferences'
import type { MapStyleId } from '@/lib/map-styles'
import { cn } from '@/lib/utils'

import { CrewDisplayToggle } from './crew-display-toggle'
import { type MapTerrain, MapTerrainSettings } from './map-terrain-settings'
import { PositionEstimateToggle } from './position-estimate-toggle'

// The map's "Réglages", persisted (map-preferences.ts). Id/label: `buildBasemapOptions`.
// In a popover on the desktop (map-settings-popover.tsx), in a panel on a phone.
const BASEMAP_OPTIONS = buildBasemapOptions('workspace.map')

const TRAIL_SMOOTHING_OPTIONS: { value: TrailSmoothingStepMinutes; labelKey: string }[] = [
	{ value: 0, labelKey: 'workspace.map.trailSmoothingNone' },
	{ value: 0.5, labelKey: 'workspace.map.trailSmoothing30s' },
	{ value: 1, labelKey: 'workspace.map.trailSmoothing1m' },
	{ value: 5, labelKey: 'workspace.map.trailSmoothing5m' },
	{ value: 10, labelKey: 'workspace.map.trailSmoothing10m' },
	{ value: 30, labelKey: 'workspace.map.trailSmoothing30m' },
]

export interface MapSettingsProps {
	mapStyleId: MapStyleId
	setMapStyleId: Dispatch<SetStateAction<MapStyleId>>
	trailSmoothingStepMinutes: TrailSmoothingStepMinutes
	setTrailSmoothingStepMinutes: Dispatch<SetStateAction<TrailSmoothingStepMinutes>>
	showAssetLabels: boolean
	setShowAssetLabels: Dispatch<SetStateAction<boolean>>
	trailWindowMinutes: TrailWindowMinutes
	setTrailWindowMinutes: Dispatch<SetStateAction<TrailWindowMinutes>>
	showPoiLabels: boolean
	setShowPoiLabels: Dispatch<SetStateAction<boolean>>
}

/** What the settings read and change, the 3D relief included. */
export type MapSettingsControlProps = MapSettingsProps & { terrain: MapTerrain }

export function MapSettingsContent({
	mapStyleId,
	setMapStyleId,
	trailSmoothingStepMinutes,
	setTrailSmoothingStepMinutes,
	showAssetLabels,
	setShowAssetLabels,
	trailWindowMinutes,
	setTrailWindowMinutes,
	showPoiLabels,
	setShowPoiLabels,
	terrain,
	// The phone keeps its own « Noms des POI », off by default.
	persistPoiLabels = persistShowPoiLabels,
}: MapSettingsControlProps & { persistPoiLabels?: typeof persistShowPoiLabels }) {
	const { t } = useTranslation()

	return (
		<>
			<div className="flex flex-col gap-1.5">
				<span className="text-xs font-medium text-muted-foreground uppercase">
					{t('workspace.map.basemap')}
				</span>
				<div className="flex flex-wrap gap-1.5">
					{BASEMAP_OPTIONS.map((option) => (
						<button
							key={option.id}
							type="button"
							aria-pressed={mapStyleId === option.id}
							onClick={() => {
								setMapStyleId(option.id)
								persistMapStyleId(window.localStorage, option.id)
							}}
							className={cn(
								'rounded-md px-2 py-1 text-xs',
								mapStyleId === option.id
									? 'bg-primary text-primary-foreground'
									: 'bg-muted hover:bg-accent',
							)}
						>
							{t(option.labelKey)}
							{isThirdPartyBasemap(option.id, HAS_INSTANCE_STYLE) && (
								<span className="ml-1 opacity-70">{t('workspace.map.basemapOnline')}</span>
							)}
						</button>
					))}
				</div>
			</div>
			<MapTerrainSettings terrain={terrain} />
			<div className="flex flex-col gap-1.5">
				<span className="flex items-center gap-1 text-xs font-medium text-muted-foreground uppercase">
					{t('workspace.map.trailSmoothing')}
				</span>
				<div className="flex flex-wrap gap-1.5">
					{TRAIL_SMOOTHING_OPTIONS.map((option) => (
						<button
							key={option.value}
							type="button"
							aria-pressed={trailSmoothingStepMinutes === option.value}
							onClick={() => {
								setTrailSmoothingStepMinutes(option.value)
								persistTrailSmoothingStepMinutes(window.localStorage, option.value)
							}}
							className={cn(
								'rounded-md px-2 py-1 text-xs',
								trailSmoothingStepMinutes === option.value
									? 'bg-primary text-primary-foreground'
									: 'bg-muted hover:bg-accent',
							)}
						>
							{t(option.labelKey)}
						</button>
					))}
				</div>
			</div>
			<label className="flex items-center gap-2 text-sm">
				<input
					type="checkbox"
					checked={showAssetLabels}
					onChange={(event) => {
						setShowAssetLabels(event.target.checked)
						persistShowAssetLabels(window.localStorage, event.target.checked)
					}}
				/>
				{t('workspace.map.showAssetLabels')}
			</label>
			<div className="flex flex-col gap-1.5">
				<span className="text-xs font-medium text-muted-foreground uppercase">
					{t('workspace.map.trailWindow')}
				</span>
				<div className="flex flex-wrap gap-1.5">
					{TRAIL_WINDOW_MINUTES.map((minutes) => (
						<button
							key={minutes}
							type="button"
							aria-pressed={trailWindowMinutes === minutes}
							onClick={() => {
								setTrailWindowMinutes(minutes)
								persistTrailWindowMinutes(window.localStorage, minutes)
							}}
							className={cn(
								'rounded-md px-2 py-1 text-xs',
								trailWindowMinutes === minutes
									? 'bg-primary text-primary-foreground'
									: 'bg-muted hover:bg-accent',
							)}
						>
							{formatTrailWindowLabel(minutes)}
						</button>
					))}
				</div>
			</div>
			<label className="flex items-center gap-2 text-sm">
				<input
					type="checkbox"
					checked={showPoiLabels}
					onChange={(event) => {
						setShowPoiLabels(event.target.checked)
						persistPoiLabels(window.localStorage, event.target.checked)
					}}
				/>
				{t('workspace.map.showPoiLabels')}
			</label>
			<PositionEstimateToggle />
			<CrewDisplayToggle />
		</>
	)
}
