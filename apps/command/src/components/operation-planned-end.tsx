import { useTranslation } from 'react-i18next'

import { useNow } from '@/hooks/use-now'
import {
	type PlannedEndOperation,
	plannedEndLabel,
	plannedEndPhase,
} from '@/lib/operation-planned-end'
import { cn } from '@/lib/utils'

export { formatRemaining } from '@/lib/operation-planned-end'

// Planned end of an Operation (`plannedEndAt`) and the time left, next to its
// status, orange from the last hour on (07-pendant.png). Nothing once it is closed.
export function OperationPlannedEnd({ operation }: { operation: PlannedEndOperation }) {
	const { t, i18n } = useTranslation()
	const nowMs = useNow(30_000)
	const phase = plannedEndPhase(operation, nowMs)
	if (!operation.plannedEndAt || phase === 'none' || phase.startsWith('closed')) return null
	const urgent = phase !== 'running'
	return (
		<span
			className={cn(
				'text-sm',
				urgent ? 'font-medium text-amber-900 dark:text-amber-300' : 'text-muted-foreground',
			)}
			data-testid="operation-planned-end"
			data-phase={phase}
		>
			{plannedEndLabel(t, operation.plannedEndAt, nowMs, i18n.language)}
		</span>
	)
}
