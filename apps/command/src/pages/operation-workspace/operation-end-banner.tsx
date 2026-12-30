import { Link } from '@tanstack/react-router'
import { Clock } from 'lucide-react'
import type { ReactNode } from 'react'
import { Trans, useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { useNow } from '@/hooks/use-now'
import {
	type PlannedEndOperation,
	formatClockTime,
	plannedEndPhase,
} from '@/lib/operation-planned-end'
import { cn } from '@/lib/utils'

import { OperationExportDialog } from './operation-export-dialog'

interface OperationEndBannerProps {
	operation: PlannedEndOperation & { id: string; owningOrganizationId: string | null }
	// The owning Organization is at the `TRIAL` Palier: the closed banner points to the next one.
	trial: boolean
	// Admin or Éditeur of the Operation, who may export it.
	canExport: boolean
}

// Under the Operation header (07-pendant.png). In the last hour before the planned
// end, and until the sweep closes it: when it closes and how to keep the data. Once closed
// by reaching its planned end: that it is closed, and for a trial where to go next.
export function OperationEndBanner({ operation, trial, canExport }: OperationEndBannerProps) {
	const { t, i18n } = useTranslation()
	const nowMs = useNow(15_000)
	const phase = plannedEndPhase(operation, nowMs)

	if ((phase === 'lastHour' || phase === 'pastEnd') && operation.plannedEndAt) {
		const time = formatClockTime(new Date(operation.plannedEndAt), i18n.language)
		return (
			<Banner tone="warning" testId="operation-end-banner-last-hour">
				<Trans i18nKey="operations.endBanner.lastHour" values={{ time }} components={strong} />
				{canExport && (
					<OperationExportDialog
						operationId={operation.id}
						label={t('operations.endBanner.export')}
					/>
				)}
			</Banner>
		)
	}

	if (phase !== 'closedAtEnd') return null
	const organizationId = operation.owningOrganizationId
	return (
		<Banner tone="done" testId="operation-end-banner-closed">
			<Trans
				i18nKey={trial ? 'operations.endBanner.closedTrial' : 'operations.endBanner.closed'}
				components={strong}
			/>
			{trial && organizationId && (
				<Button asChild>
					<Link to="/organizations/$organizationId/operations" params={{ organizationId }}>
						{t('operations.endBanner.next')}
					</Link>
				</Button>
			)}
		</Banner>
	)
}

const strong = { strong: <strong className="font-semibold" /> }

export const TONES = {
	warning: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100',
	done: 'bg-primary-50 text-primary-800 dark:bg-primary-800/40 dark:text-primary-100',
}

function Banner({
	tone,
	testId,
	children,
}: { tone: keyof typeof TONES; testId: string; children: [ReactNode, ReactNode] }) {
	const [text, action] = children
	return (
		<output
			data-testid={testId}
			className={cn(
				'flex w-full items-center justify-between gap-4 border-b px-4 py-2.5',
				TONES[tone],
			)}
		>
			<p className="flex items-center gap-2.5 text-sm">
				<Clock aria-hidden="true" className="size-4 shrink-0" />
				<span>{text}</span>
			</p>
			{action}
		</output>
	)
}
