// (mockup 2601-rejeu-suivi/01) — the rows the phone's measures add to the timeline:
// network, signal and app state, the stretches where the app was stopped, and the legend.
// A row without any measure is left out. Each writes its value at the cursor in text.
import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'

import { networkLabel } from '@/lib/phone-replay-causes'
import {
	type AppValue,
	type MeasureTracks,
	NETWORK_COLORS,
	type Span,
	isStopped,
	spanAt,
} from '@/lib/phone-replay-measures'
import { type TimeWindow, timeToX } from '@/lib/phone-replay-timeline'

import { CHECK_IN_COLORS, Row } from './phone-replay-timeline-rows'

const key = 'instanceAdmin.replay.timeline'

interface Props {
	tracks: MeasureTracks
	at: number
	window: TimeWindow
	width: number
}

type Look = { label: string; style?: CSSProperties; className?: string }

/** « Aucun » is hatched: it reads apart from every network in both themes. */
const NO_NETWORK_STYLE: CSSProperties = {
	background: 'repeating-linear-gradient(45deg, #f3efeb 0 5px, #8f857d 5px 7px)',
	color: '#1c1815',
}

const APP_LOOKS: Record<AppValue, Omit<Look, 'label'>> = {
	foreground: { style: { background: '#3b7a12', color: '#ffffff' } },
	background: { className: 'bg-muted text-foreground' },
	powerSaver: { style: { background: '#f0c36a', color: '#1c1815' } },
	stopped: { style: { background: '#c23030', color: '#ffffff' } },
}

function Bands<T>({
	spans,
	look,
	window,
	width,
}: Omit<Props, 'tracks' | 'at'> & { spans: readonly Span<T>[]; look: (value: T) => Look }) {
	return spans
		.filter((span) => span.to > window.from && span.from < window.to)
		.map((span) => {
			const left = Math.max(0, timeToX(window, width, span.from))
			const right = Math.min(width, timeToX(window, width, span.to))
			const { label, style, className } = look(span.value)
			return (
				<span
					key={span.from}
					className={`absolute inset-y-1 overflow-hidden rounded-sm px-1.5 text-xs leading-6 font-semibold whitespace-nowrap ${className ?? ''}`}
					style={{ ...style, left, width: Math.max(1, right - left - 1) }}
				>
					{right - left > label.length * 7 + 12 ? label : null}
				</span>
			)
		})
}

export function NetworkRows({ tracks, at, window, width }: Props) {
	const { t } = useTranslation()
	if (tracks.network.length === 0) return null
	const network = spanAt(tracks.network, at)?.value
	const signal = spanAt(tracks.signal, at)?.value
	const look = (value: string): Look =>
		value === 'none'
			? { label: t('instanceAdmin.replay.network.noneShort'), style: NO_NETWORK_STYLE }
			: {
					label: networkLabel(t, value),
					style: {
						background: NETWORK_COLORS[value]?.fill,
						color: NETWORK_COLORS[value]?.ink,
					},
				}
	return (
		<>
			<Row
				name={t(`${key}.rows.network`)}
				value={network ? networkLabel(t, network) : '–'}
				height={32}
			>
				<Bands spans={tracks.network} look={look} window={window} width={width} />
			</Row>
			{tracks.hasSignal && (
				<Row
					name={t(`${key}.rows.signal`)}
					value={
						signal === undefined
							? '–'
							: signal === 0
								? t(`${key}.signal.none`)
								: t(`${key}.signal.value`, { value: signal })
					}
					height={40}
				>
					<svg aria-hidden="true" className="absolute inset-0 size-full overflow-visible">
						<path
							d={stepPath(tracks.signal, window, width, 40)}
							fill="none"
							strokeWidth={2}
							strokeLinejoin="round"
							className="stroke-[#6a4fc4] dark:stroke-[#a18fe0]"
						/>
					</svg>
				</Row>
			)}
		</>
	)
}

/** The signal as steps from 0 to 4, broken where no measure holds. */
function stepPath(spans: readonly Span<number>[], window: TimeWindow, width: number, h: number) {
	let path = ''
	let end: number | null = null
	for (const span of spans) {
		if (span.to < window.from || span.from > window.to) continue
		const y = (2 + (1 - span.value / 4) * (h - 4)).toFixed(1)
		const x0 = Math.max(0, timeToX(window, width, span.from)).toFixed(1)
		const x1 = Math.min(width, timeToX(window, width, span.to)).toFixed(1)
		path += `${end === span.from ? 'L' : 'M'}${x0} ${y}H${x1}`
		end = span.to
	}
	return path
}

export function AppRow({ tracks, at, window, width }: Props) {
	const { t } = useTranslation()
	if (tracks.app.length === 0) return null
	const name = (value: AppValue) => t(`${key}.app.${value}`)
	const current = spanAt(tracks.app, at)?.value
	const value = (raw: AppValue | { stopped: string | null }) => (isStopped(raw) ? 'stopped' : raw)
	return (
		<Row
			name={t(`${key}.rows.app`)}
			value={current === undefined ? '–' : name(value(current))}
			height={32}
		>
			<Bands
				spans={tracks.app}
				look={(raw) => ({ label: name(value(raw)), ...APP_LOOKS[value(raw)] })}
				window={window}
				width={width}
			/>
		</Row>
	)
}

/** The stretches where the app was stopped, across every row. */
export function StoppedOverlay({ tracks, window, width }: Omit<Props, 'at'>) {
	return tracks.app
		.filter((span) => isStopped(span.value) && span.to > window.from && span.from < window.to)
		.map((span) => {
			const left = Math.max(0, timeToX(window, width, span.from))
			const right = Math.min(width, timeToX(window, width, span.to))
			return (
				<span
					key={span.from}
					className="absolute top-8 bottom-0 bg-[#d03b3b]/10"
					style={{ left, width: right - left }}
				/>
			)
		})
}

function Swatch({ className, style, round }: Omit<Look, 'label'> & { round?: boolean }) {
	const shape = round ? 'size-3 rounded-full' : 'h-2.5 w-3.5 rounded-sm'
	return <span className={`block shrink-0 ${shape} ${className ?? ''}`} style={style} />
}

export function MeasureLegend({ tracks, outings }: { tracks: MeasureTracks; outings: boolean }) {
	const { t } = useTranslation()
	const wifi = tracks.network.some((span) => span.value === 'wifi')
	const app = tracks.app.length > 0
	const items = [
		wifi && { label: networkLabel(t, 'wifi'), style: { background: NETWORK_COLORS.wifi?.fill } },
		app && { label: t(`${key}.legend.foreground`), ...APP_LOOKS.foreground },
		app && { label: t(`${key}.legend.stopped`), ...APP_LOOKS.stopped },
		app && { label: t(`${key}.legend.powerSaver`), ...APP_LOOKS.powerSaver },
		outings && { label: t(`${key}.legend.onTime`), className: CHECK_IN_COLORS.onTime, round: true },
		outings && { label: t(`${key}.legend.late`), className: CHECK_IN_COLORS.late, round: true },
	].filter(Boolean) as (Look & { round?: boolean })[]
	if (items.length === 0) return null
	return (
		<ul className="flex flex-wrap gap-x-4 gap-y-1.5 border-t px-4 py-2.5 text-sm">
			{items.map((item) => (
				<li key={item.label} className="flex items-center gap-1.5">
					<Swatch className={item.className} style={item.style} round={item.round} />
					{item.label}
				</li>
			))}
		</ul>
	)
}
