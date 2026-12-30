import { SERVER_METRICS_PERIODS, type ServerMetricsPeriod } from '@faufil/domain'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

const key = 'instanceAdmin.server'

// The period of Santé's « Évolution »: the curves and their peaks follow it, « Maintenant »
// does not.
export function PeriodPicker({
	period,
	onPeriod,
}: {
	period: ServerMetricsPeriod
	onPeriod: (period: ServerMetricsPeriod) => void
}) {
	const { t } = useTranslation()
	return (
		// biome-ignore lint/a11y/useSemanticElements: a group of toggle buttons, not a form fieldset
		<div
			role="group"
			aria-label={t(`${key}.period`)}
			className="inline-flex rounded-lg bg-muted p-1"
		>
			{SERVER_METRICS_PERIODS.map((value) => (
				<button
					key={value}
					type="button"
					aria-pressed={value === period}
					data-testid={`server-metrics-period-${value}`}
					onClick={() => onPeriod(value)}
					className={cn(
						'min-h-8 rounded-md px-3 text-sm text-muted-foreground hover:text-foreground',
						value === period && 'bg-background font-medium text-foreground shadow-sm',
					)}
				>
					{t(`${key}.periods.${value}`)}
				</button>
			))}
		</div>
	)
}
