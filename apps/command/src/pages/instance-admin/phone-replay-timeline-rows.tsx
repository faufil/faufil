// (mockup 2601-rejeu-suivi/01) — the rows of the replay timeline. Each writes its value
// at the cursor in text, left of the drawing: the colour never carries the information alone.
import { type ReactNode, memo, useCallback, useEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import {
	type OutingMark,
	type TimeWindow,
	isLive,
	lagFraction,
	thinOut,
	timeToX,
} from '@/lib/phone-replay-timeline'
import { type ReplayViewPoint, SENDING_COLORS, formatReplayDuration } from '@/lib/phone-replay-view'

const key = 'instanceAdmin.replay.timeline'
// The plot column of every row, and where it sits in the timeline: 1rem of padding, then
// the 10rem and 3rem columns of `ROW_GRID`. The ticks and the cursor are laid over it.
const ROW_GRID = 'grid grid-cols-[10rem_3rem_minmax(0,1fr)]'
export const PLOT_AREA = 'right-4 left-[14rem]'

/** A burst of « À regarder »: the fan of the « Envoi des points » row. */
export interface Burst {
	receivedAt: number
	count: number
}

export const CHECK_IN_COLORS = {
	onTime: 'bg-[#2f7d32] dark:bg-[#5cb860]',
	late: 'bg-[#d9591f]',
} as const

export function Row({
	name,
	value,
	axis,
	height,
	children,
}: {
	name: string
	value: string
	/** Each label with its height in the row, from 0 (top) to 1 (bottom). */
	axis?: readonly (readonly [string, number])[]
	height: number
	children: ReactNode
}) {
	return (
		<div className={`${ROW_GRID} border-t py-2`}>
			<div className="flex flex-col pr-2 text-sm">
				<span className="text-muted-foreground">{name}</span>
				<span className="font-semibold">{value}</span>
			</div>
			<div className="relative pr-2 text-xs text-muted-foreground tabular-nums">
				{axis?.map(([label, at]) => (
					<span
						key={label}
						className="absolute right-2 whitespace-nowrap"
						style={{ top: `${at * 100}%`, transform: `translateY(-${at * 100}%)` }}
					>
						{label}
					</span>
				))}
			</div>
			<div className="relative" style={{ height }}>
				{children}
			</div>
		</div>
	)
}

interface RowProps {
	point: ReplayViewPoint | null
	visible: readonly ReplayViewPoint[]
	window: TimeWindow
	width: number
}

const SENDING_HEIGHT = 72
const LAG_HEIGHT = 72

function sendingValue(point: ReplayViewPoint | null): 'live' | 'late' | 'none' {
	if (!point) return 'none'
	return isLive(point) ? 'live' : 'late'
}

export function SendingRow({
	point,
	visible,
	bursts,
	window,
	width,
}: RowProps & { bursts: readonly Burst[] }) {
	const { t } = useTranslation()
	const shown = bursts.filter(
		(burst) => burst.receivedAt >= window.from && burst.receivedAt <= window.to,
	)
	let lastLabel = Number.NEGATIVE_INFINITY
	return (
		<Row
			name={t(`${key}.rows.sending`)}
			value={t(`instanceAdmin.replay.band.${sendingValue(point)}`)}
			axis={[
				[t(`${key}.captured`), 0],
				[t(`${key}.received`), SENDING_HEIGHT / (SENDING_HEIGHT + 20)],
			]}
			height={SENDING_HEIGHT + 20}
		>
			<SendingCanvas visible={visible} window={window} width={width} />
			{shown.map((burst) => {
				const x = timeToX(window, width, burst.receivedAt)
				const labelled = x - lastLabel > 60
				if (labelled) lastLabel = x
				return (
					<div
						key={burst.receivedAt}
						className="absolute"
						style={{ left: x, top: SENDING_HEIGHT - 5 }}
					>
						<span
							className="absolute size-2.5 -translate-x-1/2 rounded-full border border-card"
							style={{ background: SENDING_COLORS.late }}
						/>
						{labelled && (
							<span className="absolute top-3 -translate-x-1/2 text-xs font-medium whitespace-nowrap">
								{t(`${key}.burst`, { count: burst.count })}
							</span>
						)}
					</div>
				)
			})}
		</Row>
	)
}

function useCanvas(
	width: number,
	height: number,
	draw: (context: CanvasRenderingContext2D) => void,
) {
	const ref = useRef<HTMLCanvasElement>(null)
	useEffect(() => {
		const canvas = ref.current
		const context = width > 0 ? canvas?.getContext('2d') : null
		if (!canvas || !context) return
		const ratio = globalThis.devicePixelRatio || 1
		canvas.width = Math.round(width * ratio)
		canvas.height = Math.round(height * ratio)
		context.setTransform(ratio, 0, 0, ratio, 0, 0)
		context.clearRect(0, 0, width, height)
		draw(context)
	}, [width, height, draw])
	return ref
}

const SendingCanvas = memo(function SendingCanvas({
	visible,
	window,
	width,
}: Omit<RowProps, 'point'>) {
	const draw = useCallback(
		(context: CanvasRenderingContext2D) => {
			context.lineWidth = 1
			for (const live of [true, false]) {
				context.beginPath()
				context.strokeStyle = live ? SENDING_COLORS.live : SENDING_COLORS.late
				context.globalAlpha = 0.55
				for (const point of visible) {
					if (isLive(point) !== live) continue
					context.moveTo(timeToX(window, width, point.capturedAt), 0)
					context.lineTo(timeToX(window, width, point.receivedAt), SENDING_HEIGHT)
				}
				context.stroke()
			}
		},
		[visible, window, width],
	)
	const ref = useCanvas(width, SENDING_HEIGHT, draw)
	return (
		<canvas
			ref={ref}
			aria-hidden
			className="absolute top-0 left-0"
			style={{ width, height: SENDING_HEIGHT }}
		/>
	)
})

export function LagRow({ point, visible, window, width }: RowProps) {
	const { t } = useTranslation()
	const steps = { hour: 3600, minute: 60, tenSeconds: 10, second: 1 } as const
	const axis = Object.entries(steps).map(
		([step, seconds]) => [t(`${key}.lagAxis.${step}`), lagY(seconds) / LAG_HEIGHT] as const,
	)
	return (
		<Row
			name={t(`${key}.rows.lag`)}
			value={point ? formatReplayDuration(t, point.lagSeconds) : '–'}
			axis={axis}
			height={LAG_HEIGHT}
		>
			<span
				className="absolute inset-x-0 border-t border-dashed border-muted-foreground/70"
				style={{ top: lagY(10) }}
			/>
			<LagCanvas visible={visible} window={window} width={width} />
		</Row>
	)
}

const lagY = (lagSeconds: number) => (1 - lagFraction(lagSeconds)) * (LAG_HEIGHT - 4) + 2

const LagCanvas = memo(function LagCanvas({ visible, window, width }: Omit<RowProps, 'point'>) {
	const draw = useCallback(
		(context: CanvasRenderingContext2D) => {
			for (const point of visible) {
				context.fillStyle = isLive(point) ? SENDING_COLORS.live : SENDING_COLORS.late
				context.fillRect(
					timeToX(window, width, point.capturedAt) - 1,
					lagY(point.lagSeconds) - 1,
					2.5,
					2.5,
				)
			}
		},
		[visible, window, width],
	)
	const ref = useCanvas(width, LAG_HEIGHT, draw)
	return (
		<canvas
			ref={ref}
			aria-hidden
			className="absolute top-0 left-0"
			style={{ width, height: LAG_HEIGHT }}
		/>
	)
})

const LINE_HEIGHT = 56

/** A line through the visible points, broken where the value is unknown. */
function linePath(
	visible: readonly ReplayViewPoint[],
	window: TimeWindow,
	width: number,
	value: (point: ReplayViewPoint) => number | null,
	[low, high]: [number, number],
): string {
	let path = ''
	let open = false
	for (const point of thinOut(visible, width)) {
		const v = value(point)
		if (v === null) {
			open = false
			continue
		}
		const y = (1 - (Math.min(Math.max(v, low), high) - low) / (high - low)) * LINE_HEIGHT
		path += `${open ? 'L' : 'M'}${timeToX(window, width, point.capturedAt).toFixed(1)} ${y.toFixed(1)}`
		open = true
	}
	return path
}

/** Each run of the line closed down to the bottom of the row, for a shaded area. */
function areaPath(path: string): string {
	return path
		.split('M')
		.filter(Boolean)
		.map((run) => `M${run}V${LINE_HEIGHT}H${run.split(' ')[0]}Z`)
		.join('')
}

function LineChart({ path, className, area }: { path: string; className: string; area?: string }) {
	return (
		<svg aria-hidden="true" className="absolute inset-0 size-full overflow-visible">
			{area && <path d={areaPath(path)} className={area} />}
			<path d={path} fill="none" strokeWidth={1.5} className={className} />
		</svg>
	)
}

export function BatteryRow({ point, visible, window, width }: RowProps) {
	const { t } = useTranslation()
	const low = useMemo(() => {
		const levels = visible.flatMap((p) => (p.batteryLevel === null ? [] : [p.batteryLevel]))
		return Math.min(50, Math.floor(Math.min(100, ...levels) / 10) * 10)
	}, [visible])
	const path = useMemo(
		() => linePath(visible, window, width, (p) => p.batteryLevel, [low, 100]),
		[visible, window, width, low],
	)
	const percent = (value: number) => t(`${key}.percent`, { value })
	return (
		<Row
			name={t(`${key}.rows.battery`)}
			value={point?.batteryLevel == null ? '–' : percent(point.batteryLevel)}
			axis={[
				[percent(100), 0],
				[percent(low), 1],
			]}
			height={LINE_HEIGHT}
		>
			<LineChart
				path={path}
				className="stroke-[#1f7a63] dark:stroke-[#4fb89a]"
				area="fill-[#1f7a63]/10 dark:fill-[#4fb89a]/15"
			/>
		</Row>
	)
}

export function AccuracyRow({ point, visible, window, width }: RowProps) {
	const { t } = useTranslation()
	const high = useMemo(() => {
		const worst = Math.max(0, ...visible.map((p) => p.accuracy))
		return Math.min(200, Math.max(50, Math.ceil(worst / 10) * 10))
	}, [visible])
	const path = useMemo(
		() => linePath(visible, window, width, (p) => -p.accuracy, [-high, 0]),
		[visible, window, width, high],
	)
	const meters = (value: number) => t(`${key}.meters`, { value: Math.round(value) })
	return (
		<Row
			name={t(`${key}.rows.accuracy`)}
			value={point ? meters(point.accuracy) : '–'}
			axis={[
				[meters(0), 0],
				[meters(high), 1],
			]}
			height={LINE_HEIGHT}
		>
			<LineChart path={path} className="stroke-muted-foreground" />
		</Row>
	)
}

export function SoloRow({
	marks,
	at,
	window,
	width,
}: {
	marks: readonly OutingMark[]
	at: number
	window: TimeWindow
	width: number
}) {
	const { t } = useTranslation()
	const running = marks.some((mark) => at >= mark.from && at <= mark.to)
	const x = (time: number) => Math.min(Math.max(timeToX(window, width, time), 0), width)
	return (
		<Row
			name={t(`${key}.rows.solo`)}
			value={t(`${key}.solo.${running ? 'running' : 'none'}`)}
			height={28}
		>
			{marks.map((mark) => (
				<div key={mark.from}>
					<span
						className="absolute inset-y-0 rounded-full bg-[#2f7d32]/15"
						style={{ left: x(mark.from), width: x(mark.to) - x(mark.from) }}
					/>
					{mark.checkIns
						.filter((checkIn) => checkIn.at >= window.from && checkIn.at <= window.to)
						.map((checkIn) => (
							<span
								key={checkIn.at}
								className="absolute top-1/2 flex -translate-x-[7px] -translate-y-1/2 items-center gap-1.5 text-xs whitespace-nowrap"
								style={{ left: x(checkIn.at) }}
							>
								<span
									className={`size-3.5 rounded-full border-2 border-card ${checkIn.lateSeconds === null ? CHECK_IN_COLORS.onTime : CHECK_IN_COLORS.late}`}
								/>
								{checkIn.lateSeconds !== null &&
									t(`${key}.solo.late`, { duration: formatReplayDuration(t, checkIn.lateSeconds) })}
							</span>
						))}
				</div>
			))}
		</Row>
	)
}
