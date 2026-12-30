import { type LoadLevel, type ServerMetricsPeriod, periodUsesSnapshots } from '@faufil/domain'
import { useTranslation } from 'react-i18next'

import { MB } from './server-metrics-shared'

// Bar and curve colours of a level: the one rule of Santé (`currentLevel`).
export const BAR_FILL: Record<LoadLevel, string> = {
	ok: 'bg-primary',
	warn: 'bg-warning',
	alert: 'bg-destructive',
}
export const CURVE_STROKE: Record<LoadLevel, string | undefined> = {
	ok: undefined,
	warn: 'stroke-warning',
	alert: 'stroke-destructive',
}

// Numbers of Santé in the app's language: cores, gigabytes, megabytes per second, and the
// instant of a peak (the date before the time beyond 24 h).
export function useServerFormat(period: ServerMetricsPeriod) {
	const { i18n } = useTranslation()
	const lng = i18n.language
	const one = (value: number) => value.toLocaleString(lng, { maximumFractionDigits: 1 })
	return {
		cores: one,
		gb: (bytes: number) => one(bytes / 1000 / MB),
		mbps: (bytesPerSec: number) => one(bytesPerSec / MB),
		percent: (value: number) => `${Math.round(value)} %`,
		peakTime: (iso: string) =>
			new Date(iso).toLocaleString(
				lng,
				periodUsesSnapshots(period)
					? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }
					: { hour: '2-digit', minute: '2-digit' },
			),
		clock: (iso: string) =>
			new Date(iso).toLocaleTimeString(lng, { hour: '2-digit', minute: '2-digit' }),
	}
}
export type ServerFormat = ReturnType<typeof useServerFormat>

export function highestOf(values: readonly (number | null)[]): number | null {
	const plotted = values.filter((v): v is number => v !== null)
	return plotted.length > 0 ? Math.max(...plotted) : null
}

export const round = (value: number | null, digits = 0, locale?: string) =>
	value === null ? '–' : value.toLocaleString(locale, { maximumFractionDigits: digits })
