import { cn } from '@/lib/utils'

const COMPACT_WIDTH = 96
const COMPACT_HEIGHT = 26
const FULL_HEIGHT = 72
const FULL_VIEW_WIDTH = 320

export interface MetricCurveAxes {
	// Top of the scale (e.g. "8 000 Mo"), and the period's first and last instants.
	maxLabel: string
	startLabel: string
	endLabel: string
}

// The one curve of the instance administration: the Vue d'ensemble tiles' mini-courbes and
// the "Serveur" tab's charts are the same component, no charting library. A `null` is an empty point (a CronJob gap, a counter restart, a read
// error): the line breaks there instead of interpolating through it, never an invented
// zero. Fewer than two plottable points leave the reserved-but-empty space in compact mode.
//
// - compact (default): fixed 96x26, scaled between the lowest and highest point.
// - `axes`: full width, a baseline and the scale/period labels. The scale starts at 0 and
//   ends at `max` when the quantity has a natural ceiling (a disk, the memory), else at the
//   highest point seen.
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: the compact and full variants share the scale and the SVG; the scale and segment math can move to a pure helper
export function MetricCurve({
	points,
	max,
	axes,
	label,
	testId,
	className,
	strokeClassName,
}: {
	points: (number | null)[]
	max?: number
	axes?: MetricCurveAxes
	label?: string
	testId?: string
	className?: string
	// Overrides the line's colour (default `stroke-primary`).
	strokeClassName?: string
}) {
	const full = axes !== undefined
	const width = full ? FULL_VIEW_WIDTH : COMPACT_WIDTH
	const height = full ? FULL_HEIGHT : COMPACT_HEIGHT
	const plotted = points.filter((value): value is number => value !== null)

	let floor = 0
	let top = 1
	if (full) {
		top = max ?? Math.max(...plotted, 0)
		if (top <= 0) top = 1
	} else if (plotted.length > 0) {
		floor = Math.min(...plotted)
		top = Math.max(...plotted)
	}
	const range = top - floor
	const pad = full ? 2 : 0
	const stepX = points.length > 1 ? width / (points.length - 1) : 0

	const segments: { x: number; y: number }[][] = []
	let current: { x: number; y: number }[] = []
	points.forEach((value, index) => {
		if (value === null) {
			if (current.length > 0) segments.push(current)
			current = []
			return
		}
		const ratio = range === 0 ? 0 : (Math.min(value, top) - floor) / range
		current.push({
			x: points.length > 1 ? index * stepX : width / 2,
			y: height - pad - ratio * (height - 2 * pad),
		})
	})
	if (current.length > 0) segments.push(current)

	const empty = !full && plotted.length < 2
	const svg = (
		<svg
			data-testid={testId}
			width={full ? undefined : width}
			height={full ? undefined : height}
			viewBox={`0 0 ${width} ${height}`}
			preserveAspectRatio={full ? 'none' : undefined}
			role={label ? 'img' : 'presentation'}
			aria-label={label}
			aria-hidden={label ? undefined : true}
			className={full ? 'h-[72px] w-full' : undefined}
		>
			{full && (
				<line
					x1={0}
					x2={width}
					y1={height - 1}
					y2={height - 1}
					className="stroke-border"
					strokeWidth={1}
				/>
			)}
			{!empty &&
				segments.map((segment) =>
					segment.length > 1 ? (
						<polyline
							key={`${segment[0]?.x}-${segment.length}`}
							points={segment.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}
							fill="none"
							strokeWidth={2}
							strokeLinecap="round"
							strokeLinejoin="round"
							vectorEffect="non-scaling-stroke"
							className={cn('stroke-primary', strokeClassName)}
						/>
					) : (
						<circle
							key={`${segment[0]?.x}-dot`}
							cx={segment[0]?.x}
							cy={segment[0]?.y}
							r={2}
							className="fill-primary"
						/>
					),
				)}
		</svg>
	)

	if (!axes) return svg
	return (
		<div className={cn('space-y-1', className)}>
			<div className="text-right text-xs text-muted-foreground">{axes.maxLabel}</div>
			{svg}
			<div className="flex justify-between text-xs text-muted-foreground">
				<span>{axes.startLabel}</span>
				<span>{axes.endLabel}</span>
			</div>
		</div>
	)
}
