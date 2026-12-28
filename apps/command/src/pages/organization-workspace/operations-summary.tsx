import type { OperationStatus } from '@faufil/domain'
import { Trans, useTranslation } from 'react-i18next'

import { useCompactLayout } from '@/lib/use-compact-layout'

// What a trial Organization sees instead of the plain list: a welcome before its
// first Operation, what comes next once they are all closed, nothing in between.
type TrialHome = 'welcome' | 'closed' | null
export function trialHomeOf(operations: ReadonlyArray<{ status: string }>): TrialHome {
	if (operations.length === 0) return 'welcome'
	return operations.every((operation) => operation.status === 'CLOSED') ? 'closed' : null
}

export function OperationsSummary({
	active,
	trialClosed,
}: {
	active: ReadonlyArray<{ assetCount: number }>
	trialClosed: boolean
}) {
	const { t } = useTranslation()
	const engaged = active.reduce((sum, operation) => sum + operation.assetCount, 0)
	if (trialClosed) return t('organizationWorkspace.operationsPage.trial.closedSummary')
	if (active.length === 0) return t('organizationWorkspace.operationsPage.summaryNone')
	return (
		<Trans
			i18nKey="organizationWorkspace.operationsPage.summary"
			count={active.length}
			values={{
				assets: t('organizationWorkspace.operationsPage.engagedAssets', { count: engaged }),
			}}
			components={{ strong: <strong className="font-semibold text-foreground" /> }}
		/>
	)
}

// The line under the title. None on a phone (capture 16-operations).
export function OperationsSummaryLine(props: Parameters<typeof OperationsSummary>[0]) {
	const compact = useCompactLayout()
	if (compact) return null
	return (
		<p className="text-sm text-warm-600 dark:text-warm-300">
			<OperationsSummary {...props} />
		</p>
	)
}

// The tab the page opens on. Nothing under way: what is being prepared rather than an
// empty list. A trial whose Operations are all closed: the closed ones.
export function openingTab(
	operations: ReadonlyArray<{ status: string }>,
	trialHome: TrialHome,
): OperationStatus {
	if (trialHome === 'closed') return 'CLOSED'
	const has = (status: OperationStatus) =>
		operations.some((operation) => operation.status === status)
	return !has('ACTIVE') && has('PREPARING') ? 'PREPARING' : 'ACTIVE'
}
