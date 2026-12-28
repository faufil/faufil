import { ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import type { OperationRow } from './dialogs'

// The three steps of a missed Check-in, from the saved values: asked every N minutes, reminded
// during the grace period, then the Alert.
export function SoloTimeline({ operation }: { operation: OperationRow }) {
	const { t } = useTranslation()
	const interval = operation.soloCheckInIntervalMinutes
	const grace = operation.soloGraceMinutes
	const steps = [
		{ key: 'checkIn', count: interval, tone: 'bg-primary/10 text-primary' },
		{ key: 'reminder', count: grace, tone: 'bg-warning/20 text-amber-900 dark:text-amber-300' },
		{ key: 'alert', count: interval + grace, tone: 'bg-destructive/10 text-destructive' },
	] as const
	return (
		<ol
			aria-label={t('workspace.parametres.alerts.timeline.label')}
			className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center"
		>
			{steps.map((step, index) => (
				<li key={step.key} className="flex flex-1 items-center gap-2">
					{index > 0 && (
						<ArrowRight
							className="hidden size-4 shrink-0 text-muted-foreground sm:block"
							aria-hidden="true"
						/>
					)}
					<div className={cn('flex flex-1 flex-col rounded-md px-3 py-2', step.tone)}>
						<span className="text-sm font-medium">
							{t(`workspace.parametres.alerts.timeline.${step.key}`)}
						</span>
						<span className="text-xs">
							{t(`workspace.parametres.alerts.timeline.${step.key}Delay`, { count: step.count })}
						</span>
					</div>
				</li>
			))}
		</ol>
	)
}
