import type { OperationStatus } from '@faufil/domain'
import { useQuery } from '@tanstack/react-query'
import { Lightbulb } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { PageTitle } from '@/components/page-title'
import { useTRPC } from '@/lib/trpc'
import { useCompactLayout } from '@/lib/use-compact-layout'

import { CreateOperationDialog } from './create-operation-dialog'
import { useOperationAccess } from './operation-access'
import { OperationsByStatus } from './operations-of-status'
import { OperationsSummaryLine, openingTab, trialHomeOf } from './operations-summary'
import { trialBlockerFor } from './trial-gate'
import { TrialNextSteps, TrialWelcome } from './trial-welcome'

const STATUSES: readonly OperationStatus[] = ['ACTIVE', 'PREPARING', 'CLOSED']

// "Opérations", the Organization's home page (design-refs/1912).
// Renaming and deleting an Operation live in its Paramètres, reached by the gear.
export function OperationsPanel({
	organizationId,
	canManage,
	trial = false,
	trialDeletionAt = null,
}: {
	organizationId: string
	canManage: boolean
	// The Organization is at the `TRIAL` Tier: one Operation at a time.
	trial?: boolean
	trialDeletionAt?: Date | string | null // From `organization.get`
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { data: operations, isLoading } = useQuery(
		trpc.operation.list.queryOptions({ owningOrganizationId: organizationId }),
	)
	const accessTo = useOperationAccess(organizationId, canManage)
	// On a phone: a short « Créer », no summary line, no tabs.
	const compact = useCompactLayout()

	const [chosenTab, setChosenTab] = useState<OperationStatus>()
	const byStatus = (status: OperationStatus) =>
		operations?.filter((operation) => operation.status === status) ?? []
	const active = byStatus('ACTIVE')
	const trialHome = trial && operations ? trialHomeOf(operations) : null
	const tab = chosenTab ?? openingTab(operations ?? [], trialHome)
	// A new Operation is in preparation: show the tab it lands in.
	const showPreparing = () => setChosenTab('PREPARING')
	const lists = { statuses: STATUSES, byStatus, accessTo }
	const blocker = trial ? trialBlockerFor(operations, accessTo) : null
	const createButton = (
		<CreateOperationDialog
			organizationId={organizationId}
			disabled={!canManage}
			onCreated={showPreparing}
			trialBlocker={blocker}
			triggerLabel={compact ? t('organizationWorkspace.operationsPage.createShort') : undefined}
		/>
	)

	if (trialHome === 'welcome')
		return <TrialWelcome createButton={canManage ? createButton : null} />

	return (
		<div className="flex flex-col gap-5">
			<div className="flex flex-wrap items-center justify-between gap-4">
				<div className="flex flex-col gap-1">
					<PageTitle title={t('organizationWorkspace.nav.operations')} />
					<OperationsSummaryLine active={active} trialClosed={trialHome === 'closed'} />
				</div>
				{(canManage || trialHome === null) && createButton}
			</div>

			{isLoading && <p className="text-sm text-muted-foreground">{t('operations.loading')}</p>}
			{!isLoading && <OperationsByStatus {...lists} value={tab} onValueChange={setChosenTab} />}

			{trialHome === 'closed' && <TrialNextSteps deletionAt={trialDeletionAt} />}

			{canManage && trialHome === null && (
				<div className="flex flex-wrap items-center gap-3 rounded-xl bg-muted px-4 py-3.5">
					<Lightbulb className="size-4 shrink-0" aria-hidden="true" />
					<p className="min-w-0 flex-1 text-sm">{t('organizationWorkspace.operationsPage.tip')}</p>
					<CreateOperationDialog
						organizationId={organizationId}
						disabled={false}
						type="TRAINING"
						onCreated={showPreparing}
						trialBlocker={blocker}
						triggerLabel={t('organizationWorkspace.operationsPage.createTraining')}
						triggerVariant="outline"
					/>
				</div>
			)}
		</div>
	)
}
