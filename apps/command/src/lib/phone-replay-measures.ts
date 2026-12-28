// The phone's measures in the replay of a Suivi: network, signal, app state
// and charge as spans of time, the phone's state at each point, and the battery lost per
// hour on each network. A measure holds its value 90 s at most: the app writes one a minute,
// so a longer silence stays empty rather than repeating the last value.
import type { ReplayViewPoint } from './phone-replay-view'

type Instant = Date | string
const ms = (value: Instant) => new Date(value).getTime()

/**
 * Mockup colours (docs/design-refs/2601-rejeu-suivi), fixed values as MapLibre paint cannot
 * read CSS variables. From the slowest network to the fastest, Wi-Fi apart; `ink` writes on `fill`.
 */
export const NETWORK_COLORS: Record<string, { fill: string; ink: string }> = {
	'2g': { fill: '#cdc3f0', ink: '#1c1815' },
	'3g': { fill: '#a18fe0', ink: '#1c1815' },
	cellular: { fill: '#8f7fd6', ink: '#1c1815' },
	'4g': { fill: '#6a4fc4', ink: '#ffffff' },
	'5g': { fill: '#3f2a8c', ink: '#ffffff' },
	wifi: { fill: '#1f7a63', ink: '#ffffff' },
	other: { fill: '#8a8580', ink: '#1c1815' },
	none: { fill: '#3a3531', ink: '#ffffff' },
}

export const MEASURE_HOLD_MS = 90_000
const MIN_DRAIN_MS = 10 * 60_000
/** iPhone levels move by 5: under 2 points lost, the rate says nothing. */
const MIN_COARSE_LOSS = 2

export interface ReplayMeasureInput {
	source: 'position' | 'phone'
	capturedAt: Instant
	batteryLevel: number | null
	isCharging: boolean | null
	network: string | null
	signal: number | null
	powerSaver: boolean | null
	appState: string | null
	launchId: string | null
	exitReason: string | null
}

export interface Span<T> {
	from: number
	to: number
	value: T
}

export type AppValue = 'foreground' | 'background' | 'powerSaver' | 'stopped'

export interface PhoneState {
	network: string | null
	signal: number | null
	charging: boolean | null
	app: AppValue | null
}

/** Each sample lasts until the next one, 90 s at most; equal neighbours merge. */
export function holdSpans<T>(samples: readonly { at: number; value: T }[]): Span<T>[] {
	const spans: Span<T>[] = []
	samples.forEach((sample, i) => {
		const next = samples[i + 1]?.at ?? Number.POSITIVE_INFINITY
		const to = Math.min(next, sample.at + MEASURE_HOLD_MS)
		const last = spans.at(-1)
		if (last && last.value === sample.value && last.to >= sample.at) last.to = to
		else spans.push({ from: sample.at, to, value: sample.value })
	})
	return spans
}

/** The span holding `at`, if any. Spans are sorted and do not overlap. */
export function spanAt<T>(spans: readonly Span<T>[], at: number): Span<T> | null {
	let low = 0
	let high = spans.length - 1
	while (low <= high) {
		const mid = (low + high) >> 1
		const span = spans[mid] as Span<T>
		if (at < span.from) high = mid - 1
		else if (at >= span.to) low = mid + 1
		else return span
	}
	return null
}

const phoneOnly = (measures: readonly ReplayMeasureInput[]) =>
	measures.filter((measure) => measure.source === 'phone')

function samples<T>(
	measures: readonly ReplayMeasureInput[],
	value: (measure: ReplayMeasureInput) => T | null,
) {
	return measures.flatMap((measure) => {
		const v = value(measure)
		return v === null ? [] : [{ at: ms(measure.capturedAt), value: v }]
	})
}

export const networkSpans = (measures: readonly ReplayMeasureInput[]) =>
	holdSpans(samples(phoneOnly(measures), (m) => m.network))

/** No network reads as signal 0. */
export const signalSpans = (measures: readonly ReplayMeasureInput[]) =>
	holdSpans(samples(phoneOnly(measures), (m) => (m.network === 'none' ? 0 : m.signal)))

const chargingSpans = (measures: readonly ReplayMeasureInput[]) =>
	holdSpans(samples(measures, (m) => m.isCharging))

function appValue(measure: ReplayMeasureInput): AppValue | null {
	if (measure.appState === null) return null
	if (measure.appState === 'foreground') return 'foreground'
	return measure.powerSaver ? 'powerSaver' : 'background'
}

/**
 * Open, in the background, under the power saver, and stopped: between the last measure of
 * one launch and the first of the next. The new launch carries why the last one stopped.
 */
export function appSpans(
	measures: readonly ReplayMeasureInput[],
): Span<AppValue | { stopped: string | null }>[] {
	const phone = phoneOnly(measures)
	const spans: Span<AppValue | { stopped: string | null }>[] = holdSpans(samples(phone, appValue))
	phone.forEach((measure, i) => {
		const next = phone[i + 1]
		if (!next || !measure.launchId || !next.launchId || measure.launchId === next.launchId) return
		const from = Math.min(ms(measure.capturedAt) + MEASURE_HOLD_MS, ms(next.capturedAt))
		const to = ms(next.capturedAt)
		if (to > from) spans.push({ from, to, value: { stopped: next.exitReason } })
	})
	return spans.sort((a, b) => a.from - b.from)
}

export const isStopped = (
	value: AppValue | { stopped: string | null },
): value is { stopped: string | null } => typeof value === 'object'

/** What the replay shows of the measures, built once per replay. */
export function measureTracks(measures: readonly ReplayMeasureInput[]) {
	return {
		network: networkSpans(measures),
		signal: signalSpans(measures),
		app: appSpans(measures),
		charging: chargingSpans(measures),
		hasSignal: measures.some((measure) => measure.signal !== null),
	}
}
export type MeasureTracks = ReturnType<typeof measureTracks>

/** Each point with the phone's state when it was taken, for the map and the CSV. */
export function withPhoneState(
	points: readonly ReplayViewPoint[],
	tracks: MeasureTracks,
): ReplayViewPoint[] {
	if (tracks.network.length + tracks.app.length + tracks.charging.length === 0) return [...points]
	return points.map((point) => {
		const app = spanAt(tracks.app, point.capturedAt)?.value ?? null
		return {
			...point,
			phone: {
				network: spanAt(tracks.network, point.capturedAt)?.value ?? null,
				signal: spanAt(tracks.signal, point.capturedAt)?.value ?? null,
				charging: spanAt(tracks.charging, point.capturedAt)?.value ?? null,
				app: app === null ? null : isStopped(app) ? 'stopped' : app,
			},
		}
	})
}

export interface NetworkDrain {
	network: string
	seconds: number
	/** Battery points lost per hour; null when too little was measured to say. */
	perHour: number | null
}

/**
 * Time spent and battery lost on each network, from one phone measure to the next. A pair
 * more than 90 s apart, or charging at either end, counts for nothing.
 */
export function batteryDrainByNetwork(measures: readonly ReplayMeasureInput[]): NetworkDrain[] {
	const phone = phoneOnly(measures).filter(
		(measure) => measure.batteryLevel !== null && measure.network !== null,
	)
	const coarse = phone.every((measure) => (measure.batteryLevel as number) % 5 === 0)
	const totals = new Map<string, { ms: number; lost: number }>()
	phone.forEach((a, i) => {
		const b = phone[i + 1]
		if (!b || a.isCharging || b.isCharging) return
		const dt = ms(b.capturedAt) - ms(a.capturedAt)
		if (dt <= 0 || dt > MEASURE_HOLD_MS) return
		const total = totals.get(a.network as string) ?? { ms: 0, lost: 0 }
		total.ms += dt
		total.lost += (a.batteryLevel as number) - (b.batteryLevel as number)
		totals.set(a.network as string, total)
	})
	return [...totals]
		.map(([network, total]) => {
			const tooLittle = total.ms < MIN_DRAIN_MS || (coarse && total.lost < MIN_COARSE_LOSS)
			return {
				network,
				seconds: total.ms / 1000,
				perHour: tooLittle ? null : Math.max(0, total.lost) / (total.ms / 3_600_000),
			}
		})
		.sort((a, b) => (b.perHour ?? -1) - (a.perHour ?? -1))
}

/** The network seen most over a stretch, other than none; null without a measure. */
export function mainNetwork(spans: readonly Span<string>[], from: number, to: number) {
	const time = new Map<string, number>()
	for (const span of spans) {
		const overlap = Math.min(span.to, to) - Math.max(span.from, from)
		if (overlap > 0 && span.value !== 'none')
			time.set(span.value, (time.get(span.value) ?? 0) + overlap)
	}
	return [...time].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}
