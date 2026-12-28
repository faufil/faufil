import { Pause, Play } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import { PLAYBACK_SPEEDS } from '../time-travel-scrubber'
import { PhoneReplaySlider } from './phone-replay-slider'

export interface PhoneReplayBarProps {
	operationStart: number
	now: number
	selectedTime: number
	isLive: boolean
	isPlaying: boolean
	speed: number
	onPlayPause: () => void
	onSpeedChange: (speed: number) => void
	onScrubStart: () => void
	onScrub: (time: number) => void
	onScrubCommit: (time: number) => void
	onGoLive: () => void
}

// The Rejeu on a phone (maquette 2557, capture 14): over the map, above the bottom
// bar, playback, the time and date, the speeds, the slider across the whole width, the start of the
// Operation and « Revenir au direct ». No activity strip: there is no height for it.
export function PhoneReplayBar({
	operationStart,
	now,
	selectedTime,
	isLive,
	isPlaying,
	speed,
	onPlayPause,
	onSpeedChange,
	onScrubStart,
	onScrub,
	onScrubCommit,
	onGoLive,
}: PhoneReplayBarProps) {
	const { t, i18n } = useTranslation()
	const locale = i18n.language
	// The slider shows the finger's time while it moves, as the desktop scrubber does.
	const [dragValue, setDragValue] = useState<number | null>(null)
	const displayTime = dragValue ?? (isLive ? now : selectedTime)
	const hm = (time: number) =>
		new Date(time).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
	const date = new Date(displayTime).toLocaleDateString(locale, { day: 'numeric', month: 'long' })
	const playLabel = t(isPlaying ? 'workspace.timeTravel.pause' : 'workspace.timeTravel.play')

	function drag(time: number) {
		setDragValue(time)
		onScrub(time)
	}
	function release() {
		if (dragValue === null) return
		onScrubCommit(dragValue)
		setDragValue(null)
	}

	return (
		<section
			aria-label={t('workspace.timeTravel.sliderLabel')}
			className="touch-none rounded-2xl border bg-card px-4 pt-3 pb-2.5 shadow-lg"
		>
			<div className="flex items-center gap-3">
				<button
					type="button"
					onClick={onPlayPause}
					aria-label={playLabel}
					className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
				>
					{isPlaying ? (
						<Pause className="size-5 fill-current" />
					) : (
						<Play className="size-5 fill-current" />
					)}
				</button>
				<div className="min-w-0 flex-1 leading-tight">
					<div className="font-semibold text-2xl tabular-nums">{hm(displayTime)}</div>
					<div className="truncate text-muted-foreground text-sm">{date}</div>
				</div>
				<fieldset
					className="flex shrink-0 items-center gap-0.5 rounded-xl bg-muted p-1"
					aria-label={t('workspace.timeTravel.speed')}
				>
					{PLAYBACK_SPEEDS.map((s) => (
						<button
							key={s}
							type="button"
							onClick={() => onSpeedChange(s)}
							aria-pressed={s === speed}
							className={cn(
								'h-10 min-w-11 rounded-lg px-2 font-medium text-sm tabular-nums',
								s === speed ? 'bg-primary text-primary-foreground' : 'text-foreground',
							)}
						>
							×{s}
						</button>
					))}
				</fieldset>
			</div>
			<div className="-mx-3 mt-1">
				<PhoneReplaySlider
					from={operationStart}
					to={now}
					value={displayTime}
					label={t('workspace.timeTravel.sliderLabel')}
					valueText={`${date} ${hm(displayTime)}`}
					formatTime={hm}
					onScrubStart={onScrubStart}
					onDrag={drag}
					onRelease={release}
				/>
			</div>
			<div className="flex items-center justify-between gap-3">
				<span className="text-muted-foreground text-sm tabular-nums">
					{t('workspace.timeTravel.startAt', { time: hm(operationStart) })}
				</span>
				<button
					type="button"
					onClick={onGoLive}
					disabled={isLive}
					className="h-10 rounded-md px-1 font-semibold text-primary text-sm disabled:opacity-50"
				>
					{t('workspace.timeTravel.backToLive')}
				</button>
			</div>
		</section>
	)
}
