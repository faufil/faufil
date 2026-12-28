import { Footprints, Pause, Play } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { type ActivityBin, movingAt } from '@/lib/replay-activity'
import { cn } from '@/lib/utils'

import { ReplayPositionBanner } from './replay-position-banner'
import { TimeTravelTimeline } from './time-travel-timeline'

// Playback speeds (× real time). ×64 replays a 5 h Operation in about
// 5 min. Client only re-reads the already-loaded history faster: no server cost.
export const PLAYBACK_SPEEDS = [4, 16, 64] as const

interface TimeTravelScrubberProps {
	// All timestamps are epoch milliseconds. `operationStart` is the Operation's
	// `activatedAt`, the left bound of the timeline; `now` is the live edge.
	operationStart: number
	now: number
	selectedTime: number
	isLive: boolean
	// Animated playback, owned by the parent's rAF loop.
	isPlaying: boolean
	speed: number
	// The session's one-time history load is in flight (slider stays usable).
	isLoadingHistory: boolean
	// Moyens moving per slice of [operationStart, now].
	activity: ReadonlyArray<ActivityBin>
	onPlayPause: () => void
	onSpeedChange: (speed: number) => void
	// `onScrubStart` (pointer/key down) only pauses playback. `onScrub` fires on
	// every drag tick so the map follows the gesture, `onScrubCommit` once on release.
	onScrubStart: () => void
	onScrub: (time: number) => void
	onScrubCommit: (time: number) => void
	onGoLive: () => void
}

// The Rejeu chrome over the full-screen map: the « Position au »
// banner at the top; at the bottom, playback, the clock, the Moyens moving at T and the
// timeline from Début Opé. to Live. Purely presentational — the parent owns
// selectedTime/isLive and the replay history read at them.
export function TimeTravelScrubber({
	operationStart,
	now,
	selectedTime,
	isLive,
	isPlaying,
	speed,
	isLoadingHistory,
	activity,
	onPlayPause,
	onSpeedChange,
	onScrubStart,
	onScrub,
	onScrubCommit,
	onGoLive,
}: TimeTravelScrubberProps) {
	const { t, i18n } = useTranslation()
	const locale = i18n.language

	// While dragging, the slider shows this local value (the live tick may still move
	// `selectedTime` near the right end); `null` = not dragging, show the prop. Live, the
	// thumb sits on the edge itself rather than one tick behind it.
	const [dragValue, setDragValue] = useState<number | null>(null)
	const displayTime = dragValue ?? (isLive ? now : selectedTime)

	function drag(time: number) {
		setDragValue(time)
		onScrub(time)
	}
	function commitDrag() {
		if (dragValue === null) return
		onScrubCommit(dragValue)
		setDragValue(null)
	}

	const fullTime = `${new Date(displayTime).toLocaleDateString(locale, {
		day: 'numeric',
		month: 'short',
	})} · ${new Date(displayTime).toLocaleTimeString(locale, {
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
	})}`
	const moving = movingAt(activity, displayTime)
	const playLabel = t(isPlaying ? 'workspace.timeTravel.pause' : 'workspace.timeTravel.play')

	return (
		<>
			<ReplayPositionBanner
				isLive={isLive}
				selectedTime={displayTime}
				now={now}
				isLoadingHistory={isLoadingHistory}
				onGoLive={onGoLive}
			/>

			<section
				aria-label={t('workspace.timeTravel.sliderLabel')}
				className="absolute right-4 bottom-4 left-4 z-30 flex flex-col gap-1.5 rounded-xl border bg-card px-4 pt-3 pb-2.5 shadow-lg"
			>
				<div className="flex items-center gap-3">
					{/* From the live edge, play rewinds to the start (the parent handles it). */}
					<Button
						variant="outline"
						size="icon"
						className="size-8 shrink-0"
						onClick={onPlayPause}
						aria-label={playLabel}
						title={playLabel}
					>
						{isPlaying ? (
							<Pause className="size-4 fill-current" />
						) : (
							<Play className="size-4 fill-current" />
						)}
					</Button>
					<fieldset
						className="flex shrink-0 items-center gap-0.5 rounded-lg border p-0.5"
						aria-label={t('workspace.timeTravel.speed')}
					>
						{PLAYBACK_SPEEDS.map((s) => (
							<button
								key={s}
								type="button"
								onClick={() => onSpeedChange(s)}
								aria-pressed={s === speed}
								className={cn(
									'h-[26px] rounded-md px-2 font-medium text-[0.8rem] tabular-nums transition-colors',
									s === speed
										? 'bg-primary text-primary-foreground'
										: 'text-muted-foreground hover:bg-muted',
								)}
							>
								×{s}
							</button>
						))}
					</fieldset>
					<span className="font-semibold text-foreground text-sm tabular-nums">{fullTime}</span>
					<span
						className="flex items-center gap-1.5 text-[0.8rem] text-muted-foreground"
						data-testid="replay-moving-now"
					>
						<Footprints className="size-3.5 shrink-0" aria-hidden="true" />
						{moving === 0
							? t('workspace.timeTravel.noMovement')
							: t('workspace.timeTravel.movingNow', { count: moving })}
					</span>
				</div>
				<TimeTravelTimeline
					operationStart={operationStart}
					now={now}
					displayTime={displayTime}
					activity={activity}
					valueText={fullTime}
					onScrubStart={onScrubStart}
					onDrag={drag}
					onRelease={commitDrag}
				/>
			</section>
		</>
	)
}
