import { useTranslation } from 'react-i18next'

import type { TimeTravelPlayback } from '@/hooks/use-time-travel-playback'

import type { WorkspaceLayout } from './phone/phone-layout'
import { PhoneReplayBar } from './phone/phone-replay-bar'
import { PhoneReplayMoyen } from './phone/phone-replay-moyen'
import { ReplayPositionBanner } from './replay-position-banner'
import { TimeTravelScrubber } from './time-travel-scrubber'

// The Rejeu's controls over the map: the desktop scrubber as before, or on a phone
// the bar above the bottom bar, with the Moyen touched on the map above it.
export function ReplayControls({
	layout,
	operationStart,
	playback,
	touchedAssetId,
	onCloseTouched,
}: {
	layout: WorkspaceLayout
	operationStart: number | null
	playback: TimeTravelPlayback
	touchedAssetId: string | null
	onCloseTouched: () => void
}) {
	const { t } = useTranslation()
	if (operationStart == null) {
		return (
			<div className="pointer-events-none absolute right-5 bottom-5 left-5 z-30 rounded-xl border bg-card px-4 py-3 text-center text-sm text-muted-foreground shadow-lg">
				{t('workspace.timeTravel.notStarted')}
			</div>
		)
	}
	const controls = {
		operationStart,
		now: playback.nowMs,
		selectedTime: playback.selectedTime,
		isLive: playback.isLive,
		isPlaying: playback.isPlaying,
		speed: playback.speed,
		onPlayPause: playback.togglePlay,
		onSpeedChange: playback.setSpeed,
		onScrubStart: playback.scrubStart,
		onScrub: playback.scrub,
		onScrubCommit: playback.scrubCommit,
		onGoLive: playback.goLive,
	}
	if (layout === 'desktop') {
		return (
			<TimeTravelScrubber
				{...controls}
				isLoadingHistory={playback.isLoadingHistory}
				activity={playback.activity}
			/>
		)
	}
	return (
		<>
			{/* « Revenir au direct » is in the bar below: the banner only says where the map is. */}
			<ReplayPositionBanner
				isLive={playback.isLive}
				selectedTime={playback.selectedTime}
				now={playback.nowMs}
				isLoadingHistory={playback.isLoadingHistory}
			/>
			<div className="absolute inset-x-3 bottom-3 z-30 flex flex-col gap-2">
				{touchedAssetId && (
					<PhoneReplayMoyen
						key={touchedAssetId}
						assetId={touchedAssetId}
						time={playback.isLive ? playback.nowMs : playback.selectedTime}
						isLive={playback.isLive}
						operationStart={operationStart}
						onClose={onCloseTouched}
					/>
				)}
				<PhoneReplayBar {...controls} />
			</div>
		</>
	)
}
