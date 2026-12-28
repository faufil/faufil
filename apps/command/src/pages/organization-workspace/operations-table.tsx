import type { OperationStatus } from '@faufil/domain'
import { useTranslation } from 'react-i18next'

import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'

import type { OperationSummary } from '@/components/operation-card'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

import { type OperationAccess, OperationActions, type OperationRowAccess } from './operation-access'

// Sizes of this page only (design-refs/1912); the shared fontSize scale stays.
const SECONDARY_TEXT = 'text-warm-600 dark:text-warm-300'
const HEADER = `px-3 py-2.5 first:pl-4 last:pr-4 font-heading text-[13px] font-medium whitespace-nowrap ${SECONDARY_TEXT}`

// One tab of the Organization's Operations. Below the width the columns need,
// the table scrolls inside its frame, not the page.
export function OperationsTable({
	status,
	operations,
	accessTo,
}: {
	status: OperationStatus
	operations: OperationSummary[]
	accessTo: (operationId: string) => OperationRowAccess
}) {
	const { t } = useTranslation()
	const column = (key: string) => t(`organizationWorkspace.operationsPage.columns.${key}`)
	return (
		<div className="relative overflow-x-auto rounded-xl border border-border bg-card">
			<table className="w-full min-w-[43rem] border-collapse text-left text-sm">
				<thead className="border-b border-border bg-warm-50 dark:bg-muted/40">
					<tr>
						<th scope="col" className={HEADER}>
							{column('name')}
						</th>
						<th scope="col" className={HEADER}>
							{column('type')}
						</th>
						<th scope="col" className={HEADER}>
							{column(status)}
						</th>
						<th scope="col" className={`${HEADER} text-right`}>
							{column('assets')}
						</th>
						<th scope="col" className={`${HEADER} text-right`}>
							{column('people')}
						</th>
						<th scope="col" className={HEADER}>
							{column('role')}
						</th>
						<th scope="col" className={HEADER}>
							<span className="sr-only">{column('actions')}</span>
						</th>
					</tr>
				</thead>
				<tbody className="divide-y divide-border">
					{operations.map((operation) => (
						<OperationRow key={operation.id} operation={operation} {...accessTo(operation.id)} />
					))}
				</tbody>
			</table>
		</div>
	)
}

const CELL = 'px-3 py-3.5 whitespace-nowrap last:pr-4'
const NUMBER_CELL = `${CELL} text-right tabular-nums`

// The date the tab is about: opening, creation or closing.
function rowDate(operation: OperationSummary) {
	if (operation.status === 'ACTIVE') return operation.activatedAt ?? operation.createdAt
	if (operation.status === 'CLOSED') return operation.closedAt ?? operation.updatedAt
	return operation.createdAt
}

// One Operation of the table (design-refs/1912). The name is the only link to the
// Operation, stretched over the row (`relative` on the `<tr>`): a click anywhere opens it,
// Ctrl/Cmd+click opens a new tab. The gear sits above it.
function OperationRow({
	operation,
	access,
	myRole,
	organizationId,
}: { operation: OperationSummary } & OperationRowAccess) {
	const { t, i18n } = useTranslation()
	const day = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short' })
	const time = new Intl.DateTimeFormat(i18n.language, { timeStyle: 'short' })

	const end = operation.plannedEndAt ? new Date(operation.plannedEndAt) : null
	// The day is only said when the end is not today. Unbreakable: a narrow table wraps
	// the line after « Fin prévue », never inside the date.
	const endText =
		end && operation.status !== 'CLOSED'
			? (end.toDateString() === new Date().toDateString()
					? time.format(end)
					: `${day.format(end)} ${time.format(end)}`
				).replaceAll(' ', '\u00a0')
			: null
	const training = operation.type === 'TRAINING'

	return (
		<tr
			className={cn(
				'relative',
				access === 'open' &&
					'hover:bg-warm-50 has-[a[data-row-link]:focus-visible]:bg-warm-50 dark:hover:bg-muted/40 dark:has-[a[data-row-link]:focus-visible]:bg-muted/40',
			)}
		>
			<td className="w-full max-w-0 py-3.5 pr-3 pl-4">
				<OperationName operation={operation} access={access} />
			</td>
			<td className={CELL}>
				<Badge
					className={cn(
						'text-[13px]',
						training
							? 'bg-amber-100 text-amber-900'
							: 'bg-primary-100 text-primary-700 dark:bg-primary/15 dark:text-primary-200',
					)}
				>
					{t(training ? 'operations.typeTraining' : 'operations.typeReal')}
				</Badge>
			</td>
			<td className={CELL}>
				<span className="block">{day.format(new Date(rowDate(operation)))}</span>
				{endText && (
					<span
						className={`block text-[13px] whitespace-normal xl:whitespace-nowrap ${SECONDARY_TEXT}`}
					>
						{t('organizationWorkspace.operationsPage.plannedEnd', { time: endText })}
					</span>
				)}
			</td>
			<td className={NUMBER_CELL}>{operation.assetCount}</td>
			<td className={NUMBER_CELL}>{operation.memberCount}</td>
			<td className={cn(CELL, SECONDARY_TEXT)}>{myRole && t(`operationMembers.role.${myRole}`)}</td>
			<td className={CELL}>
				{/* Above the name's link stretched over the row, so the gear gets its own clicks. */}
				<div className="relative z-10 ml-auto flex w-fit items-center gap-1">
					<OperationActions operation={operation} access={access} organizationId={organizationId} />
					{access === 'open' && (
						<ChevronRight className={`size-4 ${SECONDARY_TEXT}`} aria-hidden="true" />
					)}
				</div>
			</td>
		</tr>
	)
}

// The name is the row's only link to the Operation, stretched over the row.
const NAME_CLASS = 'block truncate text-base font-semibold text-foreground'
const STRETCHED =
	'outline-none after:absolute after:inset-0 after:content-[""] focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset'

function OperationName({
	operation,
	access,
}: { operation: OperationSummary; access: OperationAccess }) {
	if (access !== 'open') {
		return (
			<span className={NAME_CLASS} title={operation.name}>
				{operation.name}
			</span>
		)
	}
	return (
		<Link
			to="/operations/$operationId"
			params={{ operationId: operation.id }}
			title={operation.name}
			data-row-link
			className={`${NAME_CLASS} ${STRETCHED}`}
		>
			{operation.name}
		</Link>
	)
}
