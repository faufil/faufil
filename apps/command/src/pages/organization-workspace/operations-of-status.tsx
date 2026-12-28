import type { OperationStatus } from '@faufil/domain'
import { useTranslation } from 'react-i18next'

import type { OperationSummary } from '@/components/operation-card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useCompactLayout } from '@/lib/use-compact-layout'
import type { OperationRowAccess } from './operation-access'
import { OperationsTable } from './operations-table'
import { PhoneOperationList } from './phone-operation-list'

// One tab of the Organization's Operations: a sentence when empty, else the table.
type OfStatus = {
	status: OperationStatus
	operations: OperationSummary[]
	accessTo: (operationId: string) => OperationRowAccess
}

export function OperationsOfStatus({ status, operations, accessTo }: OfStatus) {
	const { t } = useTranslation()
	if (operations.length === 0) {
		return (
			<p className="text-sm text-muted-foreground">
				{t(`organizationWorkspace.operationsPage.empty.${status}`)}
			</p>
		)
	}
	return <OperationsTable status={status} operations={operations} accessTo={accessTo} />
}

// On a phone, no tabs: the three statuses one under the other, each with its
// title and its count, a card per Operation.
function PhoneOperationSections({
	statuses,
	byStatus,
	accessTo,
}: {
	statuses: readonly OperationStatus[]
	byStatus: (status: OperationStatus) => OperationSummary[]
	accessTo: OfStatus['accessTo']
}) {
	const { t } = useTranslation()
	return statuses.map((status) => {
		const operations = byStatus(status)
		return (
			<section
				key={status}
				aria-labelledby={`operations-${status}`}
				className="flex flex-col gap-3"
			>
				<h2 id={`operations-${status}`} className="font-heading text-base font-medium">
					{t(`organizationWorkspace.operationsPage.tabs.${status}`)}
					<span className="ml-2 rounded-full bg-muted px-1.5 text-xs">{operations.length}</span>
				</h2>
				{operations.length === 0 ? (
					<p className="text-sm text-muted-foreground">
						{t(`organizationWorkspace.operationsPage.empty.${status}`)}
					</p>
				) : (
					<PhoneOperationList operations={operations} accessTo={accessTo} />
				)}
			</section>
		)
	})
}

// The three statuses as tabs on a desktop; One under the other on a phone.
export function OperationsByStatus({
	statuses,
	value,
	onValueChange,
	byStatus,
	accessTo,
}: {
	statuses: readonly OperationStatus[]
	value: OperationStatus
	onValueChange: (status: OperationStatus) => void
	byStatus: (status: OperationStatus) => OperationSummary[]
	accessTo: OfStatus['accessTo']
}) {
	const { t } = useTranslation()
	const compact = useCompactLayout()
	if (compact)
		return <PhoneOperationSections statuses={statuses} byStatus={byStatus} accessTo={accessTo} />
	return (
		<Tabs
			value={value}
			onValueChange={(next) => onValueChange(next as OperationStatus)}
			className="gap-4"
		>
			<TabsList className="h-auto w-full justify-start gap-2 rounded-none border-b bg-transparent p-0">
				{statuses.map((status) => (
					<TabsTrigger
						key={status}
						value={status}
						className="flex-none rounded-none border-b-2 border-transparent px-3 py-2.5 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none"
					>
						{t(`organizationWorkspace.operationsPage.tabs.${status}`)}
						<span className="rounded-full bg-muted px-1.5 text-xs">{byStatus(status).length}</span>
					</TabsTrigger>
				))}
			</TabsList>
			{statuses.map((status) => (
				<TabsContent key={status} value={status}>
					<OperationsOfStatus status={status} operations={byStatus(status)} accessTo={accessTo} />
				</TabsContent>
			))}
		</Tabs>
	)
}
