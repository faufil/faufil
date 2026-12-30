import { CircleCheck, TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { serverHealthSummary } from '@/lib/server-health-summary'
import { cn } from '@/lib/utils'

import type { ServerMetricsData } from './server-metrics-axes'

const key = 'instanceAdmin.server'
const TONES = {
	ok: 'bg-primary-50 text-primary-800 dark:bg-primary-800/40 dark:text-primary-100',
	warn: 'bg-amber-100 text-warning-foreground dark:bg-[color-mix(in_oklab,var(--amber-500)_15%,var(--card))] dark:text-amber-100',
	alert:
		'bg-red-100 text-red-700 dark:bg-[color-mix(in_oklab,var(--red-500)_15%,var(--card))] dark:text-red-100',
}

// « Tout va bien », else the first problem, at the top of Santé. The sentence states the
// level, so the colour is never the only sign.
export function ServerHealthBanner({ data }: { data: ServerMetricsData }) {
	const { t, i18n } = useTranslation()
	const summary = serverHealthSummary(data)
	if (!summary) return null
	let tone: keyof typeof TONES = 'alert'
	let lead: string
	let detail: string | null = null
	if (summary.kind === 'load') {
		tone = summary.level
		lead = t(`${key}.summary.load.${summary.resource}`, { percent: summary.percent })
		const gauge = summary.resource === 'disk' || summary.resource === 'memory'
		detail = t(`${key}.summary.basis.${gauge ? 'last' : 'mean'}`)
	} else if (summary.kind === 'diskFullSoon') {
		lead = t(`${key}.summary.diskFullIn`, { count: summary.diskDays })
	} else if (summary.kind === 'stale') {
		lead = summary.since
			? t(`${key}.summary.staleSince`, {
					time: new Date(summary.since).toLocaleTimeString(i18n.language, {
						hour: '2-digit',
						minute: '2-digit',
					}),
				})
			: t(`${key}.summary.staleNever`)
	} else {
		tone = 'ok'
		lead = t(`${key}.summary.ok`)
		if (summary.diskDays !== null)
			detail = t(`${key}.summary.diskFullIn`, { count: summary.diskDays })
	}
	const Icon = tone === 'ok' ? CircleCheck : TriangleAlert
	return (
		<output
			data-testid="server-health-line"
			data-level={tone}
			className={cn('flex items-center gap-3 rounded-lg px-4 py-3 text-sm', TONES[tone])}
		>
			<Icon aria-hidden className="size-5 shrink-0" />
			<p>
				<span className="font-semibold">{lead}</span>
				{detail && ` ${detail}`}
			</p>
		</output>
	)
}
