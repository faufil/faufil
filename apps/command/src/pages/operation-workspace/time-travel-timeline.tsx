import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

import type { ActivityBin } from '@/lib/replay-activity'

import { TimeTravelActivityStrip } from './time-travel-activity-strip'

const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS
const MAX_TICKS = 8

// Keys the native range input reacts to: only these count as a gesture that pauses
// playback; Tab or Shift alone passing through the focused slider must not.
const RANGE_KEYS = new Set([
	'ArrowLeft',
	'ArrowRight',
	'ArrowUp',
	'ArrowDown',
	'Home',
	'End',
	'PageUp',
	'PageDown',
])

// Whole hours between the bounds; a long Operation labels every 2nd, 3rd… hour so the
// labels never overlap.
function hourTicks(from: number, to: number): number[] {
	const first = new Date(from)
	first.setMinutes(0, 0, 0)
	const start = first.getTime() + HOUR_MS
	const step = HOUR_MS * Math.max(1, Math.ceil((to - start) / HOUR_MS / MAX_TICKS))
	const ticks: number[] = []
	for (let tick = start; tick < to; tick += step) ticks.push(tick)
	return ticks
}

// The Rejeu timeline: « Début Opé. » and « Live » bounds, the activity strip,
// the track and its slider, hour ticks. The native range input is transparent and laid
// over the track (index.css `.tt-slider`); the strip, track and ticks share its thumb's
// 8px inset so every bar and tick sits above the instant it stands for.
export function TimeTravelTimeline({
	operationStart,
	now,
	displayTime,
	activity,
	valueText,
	onScrubStart,
	onDrag,
	onRelease,
}: {
	operationStart: number
	now: number
	displayTime: number
	activity: ReadonlyArray<ActivityBin>
	valueText: string
	// Pointer or key down: pauses playback.
	onScrubStart: () => void
	// Every new value while the gesture lasts.
	onDrag: (time: number) => void
	// End of the gesture.
	onRelease: () => void
}) {
	const { t, i18n } = useTranslation()
	const hm = (time: number) =>
		new Date(time).toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit' })
	const span = Math.max(1, now - operationStart)
	const percentOf = (time: number) =>
		Math.min(100, Math.max(0, ((time - operationStart) / span) * 100))

	function handleKeyDown(e: ReactKeyboardEvent<HTMLInputElement>) {
		if (!RANGE_KEYS.has(e.key)) return
		onScrubStart()
		// Shift + arrow jumps a minute; plain arrows keep the native 1 s step.
		if (!e.shiftKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
		e.preventDefault()
		const delta = e.key === 'ArrowRight' ? MINUTE_MS : -MINUTE_MS
		onDrag(Math.min(now, Math.max(operationStart, displayTime + delta)))
	}

	return (
		<div className="flex items-end gap-2.5">
			<span className="w-16 shrink-0 pb-5 text-muted-foreground text-xs leading-snug">
				{t('workspace.timeTravel.operationStart')}
				<br />
				<span className="tabular-nums">{hm(operationStart)}</span>
			</span>
			<div className="relative min-w-0 flex-1">
				<TimeTravelActivityStrip bins={activity} selectedTime={displayTime} />
				<div className="relative mx-2 h-1 rounded-full bg-border">
					<div
						className="absolute inset-y-0 left-0 rounded-full bg-primary"
						style={{ width: `${percentOf(displayTime)}%` }}
					/>
				</div>
				<input
					type="range"
					className="tt-slider absolute inset-x-0 bottom-[10px]"
					min={operationStart}
					max={now}
					step={1000}
					value={displayTime}
					onChange={(e) => onDrag(Number(e.target.value))}
					// Pause fires at the very start of the gesture, before any value has
					// necessarily changed: a click on the current value still stops playback.
					onPointerDown={onScrubStart}
					onKeyDown={handleKeyDown}
					// A plain click is a complete pointerdown+pointerup pair, so it validates
					// at once; a drag only once released. `touchend`/`pointercancel` cover
					// interrupted gestures the same way.
					onPointerUp={onRelease}
					onPointerCancel={onRelease}
					onTouchEnd={onRelease}
					onKeyUp={onRelease}
					aria-label={t('workspace.timeTravel.sliderLabel')}
					aria-valuetext={valueText}
				/>
				<div className="relative mx-2 mt-0.5 h-4 text-[0.7rem] text-muted-foreground tabular-nums">
					{hourTicks(operationStart, now).map((tick) => (
						<span
							key={tick}
							className="absolute -translate-x-1/2"
							style={{ left: `${percentOf(tick)}%` }}
						>
							{hm(tick)}
						</span>
					))}
				</div>
			</div>
			<span className="w-14 shrink-0 pb-5 text-right text-muted-foreground text-xs leading-snug">
				{t('workspace.timeTravel.live')}
				<br />
				<span className="tabular-nums">{hm(now)}</span>
			</span>
		</div>
	)
}
