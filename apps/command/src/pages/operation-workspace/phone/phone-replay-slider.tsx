import {
	type KeyboardEvent as ReactKeyboardEvent,
	type PointerEvent as ReactPointerEvent,
	useRef,
	useState,
} from 'react'

import { MINUTE_MS, scrubStep, snapToMinute, timeAtX } from './phone-replay-scrub'

// Keys that move the time: a minute per arrow, ten with Page Up/Down, the ends with Home/End.
const KEY_STEPS: Record<string, number> = {
	ArrowLeft: -MINUTE_MS,
	ArrowDown: -MINUTE_MS,
	ArrowRight: MINUTE_MS,
	ArrowUp: MINUTE_MS,
	PageDown: -10 * MINUTE_MS,
	PageUp: 10 * MINUTE_MS,
}

/** Where the finger is, for the time shown above it. */
type Finger = { x: number; y: number }

// The Rejeu's slider on a phone: the whole track width takes the finger, the
// time follows it to the minute (phone-replay-scrub.ts), and the chosen time is shown above the
// finger. `touch-none`: the gesture neither pans the page nor goes back in the browser's history,
// and the map, a sibling of the bar, never sees it.
export function PhoneReplaySlider({
	from,
	to,
	value,
	label,
	valueText,
	formatTime,
	onScrubStart,
	onDrag,
	onRelease,
}: {
	from: number
	to: number
	value: number
	label: string
	valueText: string
	formatTime: (time: number) => string
	onScrubStart: () => void
	onDrag: (time: number) => void
	onRelease: () => void
}) {
	const trackRef = useRef<HTMLDivElement>(null)
	// The unrounded time while the finger moves: a move smaller than a minute still adds up.
	const raw = useRef(value)
	const lastX = useRef(0)
	const [finger, setFinger] = useState<Finger | null>(null)
	const percent = to > from ? ((value - from) / (to - from)) * 100 : 100

	function emit(time: number) {
		raw.current = time
		onDrag(snapToMinute(time, from, to))
	}

	function handlePointerDown(e: ReactPointerEvent<HTMLDivElement>) {
		const rect = trackRef.current?.getBoundingClientRect()
		if (!rect) return
		e.currentTarget.setPointerCapture?.(e.pointerId)
		lastX.current = e.clientX
		onScrubStart()
		emit(timeAtX(e.clientX, rect, from, to))
		setFinger({ x: e.clientX, y: e.clientY })
	}

	function handlePointerMove(e: ReactPointerEvent<HTMLDivElement>) {
		const rect = trackRef.current?.getBoundingClientRect()
		if (!finger || !rect) return
		const rise = rect.top + rect.height / 2 - e.clientY
		const dx = e.clientX - lastX.current
		lastX.current = e.clientX
		emit(scrubStep({ time: raw.current, dx, rise, width: rect.width, from, to }))
		setFinger({ x: e.clientX, y: e.clientY })
	}

	function handlePointerEnd() {
		if (!finger) return
		setFinger(null)
		onRelease()
	}

	function keyTarget(key: string): number | null {
		if (key === 'Home') return from
		if (key === 'End') return to
		const step = KEY_STEPS[key]
		return step === undefined ? null : Math.min(to, Math.max(from, value + step))
	}

	function handleKeyDown(e: ReactKeyboardEvent<HTMLDivElement>) {
		const target = keyTarget(e.key)
		if (target === null) return
		e.preventDefault()
		onScrubStart()
		emit(target)
	}

	return (
		<>
			<div
				ref={trackRef}
				role="slider"
				tabIndex={0}
				aria-label={label}
				aria-valuemin={from}
				aria-valuemax={to}
				aria-valuenow={value}
				aria-valuetext={valueText}
				data-testid="phone-replay-slider"
				className="relative flex h-11 touch-none select-none items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
				onPointerDown={handlePointerDown}
				onPointerMove={handlePointerMove}
				onPointerUp={handlePointerEnd}
				onPointerCancel={handlePointerEnd}
				onKeyDown={handleKeyDown}
				onKeyUp={(e) => {
					if (keyTarget(e.key) !== null) onRelease()
				}}
			>
				<div className="relative mx-3 h-2 flex-1 rounded-full bg-border">
					<div
						className="absolute inset-y-0 left-0 rounded-full bg-primary"
						style={{ width: `${percent}%` }}
					/>
					<div
						className="absolute top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-primary shadow"
						style={{ left: `${percent}%` }}
					/>
				</div>
			</div>
			{finger && (
				<div
					aria-hidden="true"
					data-testid="phone-replay-finger-time"
					className="pointer-events-none fixed z-50 -translate-x-1/2 rounded-lg bg-foreground px-2.5 py-1 font-semibold text-background text-lg tabular-nums shadow-lg"
					style={{ left: clampToScreen(finger.x), top: finger.y - 72 }}
				>
					{formatTime(value)}
				</div>
			)}
		</>
	)
}

// The time stays whole on screen when the finger is near an edge.
function clampToScreen(x: number): number {
	const margin = 44
	return Math.min(window.innerWidth - margin, Math.max(margin, x))
}
