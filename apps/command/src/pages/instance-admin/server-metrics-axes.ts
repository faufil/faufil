import { useTranslation } from 'react-i18next'

import type { RouterOutputs } from '@/lib/trpc'

import type { MetricCurveAxes } from './metric-curve'

export type ServerMetricsData = RouterOutputs['instanceAdmin']['serverMetrics']
export type ServerMetricsPoint = ServerMetricsData['points'][number]

// The axis labels of a Santé curve: its scale ceiling (the natural one, else the highest point)
// and the first and last instants of the period. Shared by the Machine and Faufil cards.
export function useCurveAxes(data: ServerMetricsData) {
	const { i18n } = useTranslation()
	const first = data.points[0]
	const last = data.points[data.points.length - 1]
	const timeFormat: Intl.DateTimeFormatOptions =
		data.granularity === 'hour'
			? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }
			: { hour: '2-digit', minute: '2-digit' }
	const when = (iso: string | undefined) =>
		iso ? new Date(iso).toLocaleString(i18n.language, timeFormat) : ''
	return (
		values: (number | null)[],
		max: number | null | undefined,
		format: (value: number) => string,
	): MetricCurveAxes => ({
		maxLabel: format(max ?? Math.max(0, ...values.filter((v): v is number => v !== null))),
		startLabel: when(first?.at),
		endLabel: when(last?.at),
	})
}
