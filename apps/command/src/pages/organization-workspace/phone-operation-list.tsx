import type { OperationStatus } from '@faufil/domain'
import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { OperationSummary } from '@/components/operation-card'
import { Badge } from '@/components/ui/badge'
import { WithSeparator } from '@/components/with-separator'
import { cn } from '@/lib/utils'

import { OperationActions, type OperationRowAccess } from './operation-access'

const STATUS_TEXT: Record<OperationStatus, string> = {
	ACTIVE: 'text-blue-700 dark:text-blue-400',
	PREPARING: 'text-yellow-800 dark:text-yellow-400',
	CLOSED: 'text-muted-foreground',
}

// One tab of the Organization's Operations on a phone (capture 16-operations):
// a card per Operation, its status, its Moyens and its people. The table's actions stay: the
// card opens the Operation, the gear its Paramètres, « Rejoindre » gives oneself a role.
export function PhoneOperationList({
	operations,
	accessTo,
}: {
	operations: OperationSummary[]
	accessTo: (operationId: string) => OperationRowAccess
}) {
	return (
		<ul className="flex flex-col gap-3">
			{operations.map((operation) => (
				<PhoneOperationCard key={operation.id} operation={operation} {...accessTo(operation.id)} />
			))}
		</ul>
	)
}

function PhoneOperationCard({
	operation,
	access,
	organizationId,
}: { operation: OperationSummary } & OperationRowAccess) {
	const { t } = useTranslation()
	const open = access === 'open'
	const name = 'block truncate text-lg font-semibold text-foreground'

	return (
		<li className="relative flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5 has-[a[data-row-link]:focus-visible]:ring-2 has-[a[data-row-link]:focus-visible]:ring-ring">
			<div className="flex min-w-0 flex-1 flex-col gap-0.5">
				{open ? (
					<Link
						to="/operations/$operationId"
						params={{ operationId: operation.id }}
						data-row-link
						className={`${name} outline-none after:absolute after:inset-0 after:content-[""]`}
					>
						{operation.name}
					</Link>
				) : (
					<span className={name}>{operation.name}</span>
				)}
				<p className="flex flex-wrap items-center gap-x-1.5 text-base text-muted-foreground">
					<WithSeparator className="gap-1.5">
						<span className={cn('font-semibold', STATUS_TEXT[operation.status])}>
							{t(`operations.status.${operation.status}`)}
						</span>
					</WithSeparator>
					<WithSeparator className="gap-1.5">
						{t('operations.assetCount', { count: operation.assetCount })}
					</WithSeparator>
					<span>
						{t('organizationWorkspace.operationsPage.peopleCount', {
							count: operation.memberCount,
						})}
					</span>
					{operation.type === 'TRAINING' && (
						<Badge className="bg-amber-100 text-amber-900">{t('operations.typeTraining')}</Badge>
					)}
				</p>
			</div>
			{/* Above the card's stretched link, so the gear and « Rejoindre » get their own touches. */}
			<div className="relative z-10 flex shrink-0 items-center gap-1 [&>a]:size-11">
				<OperationActions operation={operation} access={access} organizationId={organizationId} />
				{open && <ChevronRight className="size-5 text-foreground" aria-hidden="true" />}
			</div>
		</li>
	)
}
