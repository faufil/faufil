import { useTranslation } from 'react-i18next'

import { formatClockTime } from '@/lib/operation-planned-end'

// The battery of a person's phone since its first reading, for an
// Admin or an Éditeur. A line from 0 to 100 %, the start and end times beneath it, and the
// same thing in words for a screen reader.

export interface BatteryReading {
	capturedAt: Date
	level: number
}

const WIDTH = 300
const HEIGHT = 48

// The SVG points of the line: time across, 0 % at the bottom and 100 % at the top.
export function batteryCurvePoints(readings: BatteryReading[]): string {
	const first = readings[0]?.capturedAt.getTime() ?? 0
	const last = readings.at(-1)?.capturedAt.getTime() ?? first
	const span = Math.max(1, last - first)
	return readings
		.map(({ capturedAt, level }) => {
			const x = ((capturedAt.getTime() - first) / span) * WIDTH
			const y = HEIGHT - (Math.min(100, Math.max(0, level)) / 100) * HEIGHT
			return `${round(x)},${round(y)}`
		})
		.join(' ')
}

const round = (value: number) => Math.round(value * 10) / 10

export function BatteryCurve({ readings }: { readings: BatteryReading[] }) {
	const { t, i18n } = useTranslation()
	const first = readings[0]
	const last = readings.at(-1)
	// One reading draws no line.
	if (!first || !last || readings.length < 2) return null
	const start = formatClockTime(first.capturedAt, i18n.language)
	const end = formatClockTime(last.capturedAt, i18n.language)
	const label = t('workspace.personSheet.batteryCurve', {
		from: Math.round(first.level),
		to: Math.round(last.level),
		start,
		end,
	})
	return (
		<figure className="mt-2" data-testid="battery-curve">
			<svg
				role="img"
				aria-label={label}
				viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
				preserveAspectRatio="none"
				className="h-12 w-full overflow-visible"
			>
				<polyline
					points={batteryCurvePoints(readings)}
					fill="none"
					className="stroke-primary"
					strokeWidth={2}
					vectorEffect="non-scaling-stroke"
				/>
			</svg>
			<figcaption
				aria-hidden
				className="mt-1 flex justify-between border-t pt-1 text-xs text-muted-foreground"
			>
				<span>{start}</span>
				<span>{end}</span>
			</figcaption>
		</figure>
	)
}
