// (mockup 2601-rejeu-suivi/01, lower part) — the playback bar and the timeline of a
// replayed Suivi. One cursor for the page: the map, « À regarder », the bar and the rows all
// move it, and every row writes its value at the cursor in text. The sending and delay rows
// are drawn on a canvas, redrawn only when the window or the width changes, so 20 000 points
// stay fluid while the cursor moves. Nothing here reads the server again.
import { Pause, Play } from 'lucide-react'
import {
	type KeyboardEvent,
	type PointerEvent,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from 'react'
import { useTranslation } from 'react-i18next'

import type { MeasureTracks } from '@/lib/phone-replay-measures'
import {
	REPLAY_SPEEDS,
	REPLAY_ZOOMS,
	type ReplayOuting,
	type ReplaySpeed,
	type ReplayZoom,
	type TimeWindow,
	outingMark,
	pointAt,
	pointRange,
	timeTicks,
	timeToX,
	xToTime,
	zoomFor,
	zoomWindow,
} from '@/lib/phone-replay-timeline'
import type { ReplayViewPoint } from '@/lib/phone-replay-view'

import { Choices } from './phone-replay-choices'
import { AppRow, MeasureLegend, NetworkRows, StoppedOverlay } from './phone-replay-measure-rows'
import {
	AccuracyRow,
	BatteryRow,
	type Burst,
	LagRow,
	PLOT_AREA,
	SendingRow,
	SoloRow,
} from './phone-replay-timeline-rows'

const key = 'instanceAdmin.replay.timeline'

export interface ReplayCursor {
	span: TimeWindow
	/** Null until someone places it: « À regarder » marks no episode before. */
	cursorAt: number | null
	/** Where the cursor reads: the start of the Suivi until it is placed. */
	at: number
	window: TimeWindow
	zoom: ReplayZoom
	moveTo: (at: number) => void
	setZoom: (zoom: ReplayZoom) => void
	focus: (from: number, to: number) => void
}

/** The page's one cursor and zoom. The window follows the cursor when it leaves it. */
export function useReplayCursor(points: readonly ReplayViewPoint[]): ReplayCursor {
	const span = useMemo(
		() => ({ from: points[0]?.capturedAt ?? 0, to: points.at(-1)?.capturedAt ?? 0 }),
		[points],
	)
	const [cursorAt, setCursorAt] = useState<number | null>(null)
	const [zoom, setZoomState] = useState<ReplayZoom>('all')
	const [center, setCenter] = useState<number | null>(null)
	const at = Math.min(Math.max(cursorAt ?? span.from, span.from), span.to)
	const held = zoomWindow(span, zoom, center ?? at)
	// A cursor that leaves the window takes it along, from this very render.
	const left = at < held.from || at > held.to
	const shown = left ? zoomWindow(span, zoom, at) : held
	// Same object while the window holds still: the canvases redraw only when it moves.
	const window = useMemo(() => ({ from: shown.from, to: shown.to }), [shown.from, shown.to])
	useEffect(() => {
		if (left) setCenter(at)
	}, [left, at])
	const setZoom = useCallback(
		(next: ReplayZoom) => {
			setZoomState(next)
			setCenter(at)
		},
		[at],
	)
	const focus = useCallback((from: number, to: number) => {
		setCursorAt(from)
		setZoomState(zoomFor(to - from))
		setCenter((from + to) / 2)
	}, [])
	return { span, cursorAt, at, window, zoom, moveTo: setCursorAt, setZoom, focus }
}

function useWidth() {
	const [width, setWidth] = useState(0)
	const observer = useRef<ResizeObserver | null>(null)
	const ref = useCallback((element: HTMLDivElement | null) => {
		observer.current?.disconnect()
		if (!element || typeof ResizeObserver === 'undefined') return
		observer.current = new ResizeObserver(([entry]) => setWidth(entry?.contentRect.width ?? 0))
		observer.current.observe(element)
	}, [])
	return [ref, width] as const
}

function useClock() {
	const { i18n } = useTranslation()
	return useMemo(
		() => ({
			minutes: new Intl.DateTimeFormat(i18n.language, { hour: '2-digit', minute: '2-digit' }),
			seconds: new Intl.DateTimeFormat(i18n.language, { timeStyle: 'medium' }),
		}),
		[i18n.language],
	)
}

interface Props {
	points: readonly ReplayViewPoint[]
	outings: readonly ReplayOuting[]
	/** The bursts of « À regarder », counted by the server on every point. */
	bursts: readonly Burst[]
	tracks: MeasureTracks
	cursor: ReplayCursor
}

export function PhoneReplayTimeline({ points, outings, bursts, tracks, cursor }: Props) {
	const { t } = useTranslation()
	const [plotRef, width] = useWidth()
	const range = useMemo(() => pointRange(points, cursor.window), [points, cursor.window])
	const visible = useMemo(() => points.slice(range[0], range[1]), [points, range])
	const marks = useMemo(
		() => outings.map((outing) => outingMark(outing, cursor.span.to)),
		[outings, cursor.span.to],
	)
	const point = pointAt(points, cursor.at)
	const geometry = { window: cursor.window, width }
	const measures = { tracks, at: cursor.at, ...geometry }
	return (
		<section className="flex flex-col rounded-xl border bg-card" aria-label={t(`${key}.label`)}>
			<PlaybackBar cursor={cursor} />
			<div className="relative px-4 pb-3">
				<div className="h-8" />
				<SendingRow point={point} visible={visible} bursts={bursts} {...geometry} />
				<LagRow point={point} visible={visible} {...geometry} />
				<NetworkRows {...measures} />
				<BatteryRow point={point} visible={visible} {...geometry} />
				<AccuracyRow point={point} visible={visible} {...geometry} />
				<AppRow {...measures} />
				{marks.length > 0 && <SoloRow marks={marks} at={cursor.at} {...geometry} />}
				<div ref={plotRef} className={`pointer-events-none absolute inset-y-0 ${PLOT_AREA}`}>
					<Ticks window={cursor.window} width={width} />
					<StoppedOverlay tracks={tracks} {...geometry} />
				</div>
				<CursorLayer cursor={cursor} width={width} />
			</div>
			<MeasureLegend tracks={tracks} outings={marks.length > 0} />
		</section>
	)
}

function PlaybackBar({ cursor }: { cursor: ReplayCursor }) {
	const { t } = useTranslation()
	const clock = useClock()
	const [playing, setPlaying] = useState(false)
	const [speed, setSpeed] = useState<ReplaySpeed>(REPLAY_SPEEDS[0])
	const atRef = useRef(cursor.at)
	atRef.current = cursor.at
	const { span, moveTo } = cursor

	useEffect(() => {
		if (!playing) return
		let last = performance.now()
		let frame = requestAnimationFrame(function tick(now) {
			const next = atRef.current + (now - last) * speed
			last = now
			moveTo(Math.min(next, span.to))
			if (next >= span.to) setPlaying(false)
			else frame = requestAnimationFrame(tick)
		})
		return () => cancelAnimationFrame(frame)
	}, [playing, speed, span.to, moveTo])

	const played = span.to > span.from ? ((cursor.at - span.from) / (span.to - span.from)) * 100 : 0
	const toggle = () => {
		if (!playing && cursor.at >= span.to) moveTo(span.from)
		setPlaying(!playing)
	}
	return (
		<div className="flex flex-wrap items-center gap-3 border-b px-4 py-3">
			<button
				type="button"
				onClick={toggle}
				aria-label={t(playing ? `${key}.pause` : `${key}.play`)}
				className="flex size-11 items-center justify-center rounded-full bg-primary text-primary-foreground hover:bg-primary/90"
			>
				{playing ? (
					<Pause className="size-5 fill-current" />
				) : (
					<Play className="size-5 translate-x-px fill-current" />
				)}
			</button>
			<Choices
				label={t(`${key}.speed`)}
				options={REPLAY_SPEEDS}
				value={speed}
				onChange={setSpeed}
				text={(value) => t(`${key}.speedValue`, { speed: value })}
			/>
			<input
				type="range"
				aria-label={t(`${key}.progress`)}
				aria-valuetext={clock.seconds.format(cursor.at)}
				min={span.from}
				max={span.to}
				step={1000}
				value={cursor.at}
				onChange={(event) => moveTo(Number(event.target.value))}
				style={{
					background: `linear-gradient(to right, var(--primary) ${played}%, var(--muted) ${played}%)`,
				}}
				className="h-2 min-w-40 flex-1 cursor-pointer appearance-none rounded-full [&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-primary [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-primary"
			/>
			<Choices
				label={t(`${key}.zoom`)}
				options={REPLAY_ZOOMS}
				value={cursor.zoom}
				onChange={cursor.setZoom}
				text={(value) => t(`${key}.zooms.${value}`)}
			/>
		</div>
	)
}

function Ticks({ window, width }: { window: TimeWindow; width: number }) {
	const clock = useClock()
	return timeTicks(window).map((tick) => {
		const x = timeToX(window, width, tick)
		return (
			<div key={tick} className="absolute inset-y-0" style={{ left: x }}>
				<span className="absolute top-1.5 -translate-x-1/2 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
					{clock.minutes.format(tick)}
				</span>
				<span className="absolute top-8 bottom-0 w-px bg-border" />
			</div>
		)
	})
}

// The one place that takes the pointer and the keyboard over the rows.
function CursorLayer({ cursor, width }: { cursor: ReplayCursor; width: number }) {
	const { t } = useTranslation()
	const clock = useClock()
	const { window, at, span, moveTo } = cursor
	const x = timeToX(window, width, at)
	const fromPointer = (event: PointerEvent<HTMLDivElement>) =>
		moveTo(xToTime(window, width, event.clientX - event.currentTarget.getBoundingClientRect().left))
	const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		const step = (window.to - window.from) / (event.shiftKey ? 10 : 100)
		const keys: Record<string, number> = {
			ArrowLeft: at - step,
			ArrowDown: at - step,
			ArrowRight: at + step,
			ArrowUp: at + step,
			PageDown: at - (window.to - window.from) / 10,
			PageUp: at + (window.to - window.from) / 10,
			Home: span.from,
			End: span.to,
		}
		const next = keys[event.key]
		if (next === undefined) return
		event.preventDefault()
		moveTo(Math.min(Math.max(next, span.from), span.to))
	}
	return (
		<div
			role="slider"
			tabIndex={0}
			aria-label={t(`${key}.cursor`)}
			aria-valuemin={span.from}
			aria-valuemax={span.to}
			aria-valuenow={Math.round(at)}
			aria-valuetext={clock.seconds.format(at)}
			onKeyDown={onKeyDown}
			onPointerDown={(event) => {
				event.currentTarget.setPointerCapture?.(event.pointerId)
				fromPointer(event)
			}}
			onPointerMove={(event) => {
				if (event.buttons === 1) fromPointer(event)
			}}
			className={`absolute inset-y-0 ${PLOT_AREA} cursor-col-resize touch-none rounded-sm focus-visible:outline-2 focus-visible:outline-ring`}
		>
			<div className="pointer-events-none absolute inset-y-0" style={{ left: x }}>
				<span className="absolute top-0.5 -translate-x-1/2 rounded bg-foreground px-1.5 py-0.5 text-xs font-semibold whitespace-nowrap text-background tabular-nums">
					{clock.seconds.format(at)}
				</span>
				<span className="absolute top-7 bottom-0 w-px bg-foreground" />
			</div>
		</div>
	)
}
