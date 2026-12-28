import { useTranslation } from 'react-i18next'

import type { DataTableColumn } from '@/components/data-table'
import type { RouterOutputs } from '@/lib/trpc'

import { RegistryActor } from './admin-person'
import { AuditActionCell } from './audit-action-cell'

type Row = RouterOutputs['instanceAdmin']['listAuditLog']['rows'][number]
const key = 'instanceAdmin.audit'

export function useRegistryColumns(): DataTableColumn<Row>[] {
	const { t, i18n } = useTranslation()
	return [
		{
			key: 'date',
			header: t(`${key}.columns.date`),
			cell: (row) => (
				<span className="whitespace-nowrap text-muted-foreground">
					{new Date(row.createdAt).toLocaleString(i18n.language, {
						dateStyle: 'short',
						timeStyle: 'short',
					})}
				</span>
			),
		},
		{
			key: 'actor',
			header: t(`${key}.columns.actor`),
			cell: (row) => <RegistryActor row={row} />,
		},
		{
			key: 'action',
			header: t(`${key}.columns.action`),
			cell: (row) => <AuditActionCell action={row.action} />,
		},
		{
			key: 'target',
			header: t(`${key}.columns.target`),
			cell: (row) => (
				<span className="text-muted-foreground">
					{row.targetType ? `${row.targetType}: ${row.targetId ?? '—'}` : '—'}
				</span>
			),
		},
		{
			key: 'description',
			header: t(`${key}.columns.description`),
			cell: (row) => (
				<span className="flex min-w-0 flex-col">
					{row.description}
					{row.metadata != null && (
						<span className="truncate font-mono text-xs text-muted-foreground">
							{JSON.stringify(row.metadata)}
						</span>
					)}
				</span>
			),
		},
	]
}
