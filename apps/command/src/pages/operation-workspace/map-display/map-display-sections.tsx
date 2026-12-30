import { useTranslation } from 'react-i18next'

import { type CrewDisplay, setCrewDisplay, useCrewDisplay } from '@/lib/crew-display-preference'
import {
	TRAIL_SMOOTHING_STEP_MINUTES,
	TRAIL_WINDOW_MINUTES,
	type TrailSmoothingStepMinutes,
	formatTrailWindowLabel,
	persistShowAssetLabels,
	persistShowPoiLabels,
	persistTrailSmoothingStepMinutes,
	persistTrailWindowMinutes,
} from '@/lib/map-preferences'
import {
	setShowPositionEstimate,
	useShowPositionEstimate,
} from '@/lib/position-estimate-preference'

import { SectionTitle, SettingRow, SettingSwitch } from './map-display-parts'
import type { MapSettingsProps } from './map-settings-props'
import { Segmented } from './segmented'
import { Help, useTouchTargets } from './touch-targets'

const P = 'workspace.map.display'

const SMOOTHING_KEYS: Record<TrailSmoothingStepMinutes, string> = {
	0: 'workspace.map.trailSmoothingNone',
	0.5: `${P}.smoothing30s`,
	1: `${P}.smoothing1m`,
	5: `${P}.smoothing5m`,
	10: `${P}.smoothing10m`,
	30: `${P}.smoothing30m`,
}

// The phone keeps its own « Noms des POI » (`persistPoiLabels`), off by default.
export function OnMapSection({
	persistPoiLabels = persistShowPoiLabels,
	...props
}: MapSettingsProps & { persistPoiLabels?: typeof persistShowPoiLabels }) {
	const { t } = useTranslation()
	const positionEstimate = useShowPositionEstimate()
	const crewDisplay = useCrewDisplay()
	const crewOptions: { value: CrewDisplay; label: string; testId: string }[] = [
		{ value: 'shape', label: t('workspace.map.dispersedCrewShape'), testId: 'crew-display-shape' },
		{ value: 'point', label: t('workspace.map.dispersedCrewPoint'), testId: 'crew-display-point' },
	]
	return (
		<section className="flex flex-col border-t border-border pt-2.5">
			<SectionTitle>{t(`${P}.onMap`)}</SectionTitle>
			<SettingSwitch
				label={t(`${P}.assetLabels`)}
				checked={props.showAssetLabels}
				onChange={(checked) => {
					props.setShowAssetLabels(checked)
					persistShowAssetLabels(window.localStorage, checked)
				}}
			/>
			<SettingSwitch
				label={t(`${P}.poiLabels`)}
				checked={props.showPoiLabels}
				onChange={(checked) => {
					props.setShowPoiLabels(checked)
					persistPoiLabels(window.localStorage, checked)
				}}
			/>
			<SettingSwitch
				label={t(`${P}.positionEstimate`)}
				help={`${P}.positionEstimateHelp`}
				checked={positionEstimate}
				onChange={setShowPositionEstimate}
				testId="position-estimate-toggle"
			/>
			<SettingRow label={t(`${P}.dispersedCrew`)} help={`${P}.dispersedCrewHelp`}>
				<Segmented
					label={t(`${P}.dispersedCrew`)}
					options={crewOptions}
					value={crewDisplay}
					onChange={setCrewDisplay}
					className="w-[122px]"
				/>
			</SettingRow>
		</section>
	)
}

export function TrailSection(props: MapSettingsProps) {
	const { t } = useTranslation()
	const label = useTouchTargets() ? 'text-base' : 'text-sm'
	return (
		<section className="flex flex-col gap-1.5 border-t border-border pt-2.5">
			<SectionTitle help={`${P}.trailHelp`}>{t(`${P}.trail`)}</SectionTitle>
			<span className={`${label} text-muted-foreground`}>{t(`${P}.trailWindow`)}</span>
			<Segmented
				label={t(`${P}.trailWindowGroup`)}
				options={TRAIL_WINDOW_MINUTES.map((minutes) => ({
					value: minutes,
					label: formatTrailWindowLabel(minutes),
				}))}
				value={props.trailWindowMinutes}
				onChange={(minutes) => {
					props.setTrailWindowMinutes(minutes)
					persistTrailWindowMinutes(window.localStorage, minutes)
				}}
			/>
			<span className={`mt-0.5 flex items-center gap-1 ${label} text-muted-foreground`}>
				{t(`${P}.trailSmoothing`)}
				<Help i18nKey={`${P}.trailSmoothingHelp`} />
			</span>
			<Segmented
				label={t(`${P}.trailSmoothingGroup`)}
				options={TRAIL_SMOOTHING_STEP_MINUTES.map((step) => ({
					value: step,
					label: t(SMOOTHING_KEYS[step]),
				}))}
				value={props.trailSmoothingStepMinutes}
				onChange={(step) => {
					props.setTrailSmoothingStepMinutes(step)
					persistTrailSmoothingStepMinutes(window.localStorage, step)
				}}
			/>
		</section>
	)
}
