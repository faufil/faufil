import { Link } from '@tanstack/react-router'
import { MoreHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { DataTableColumn } from '@/components/data-table'
import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { RouterOutputs } from '@/lib/trpc'

import { OperationStatusBadge, OperationTypeBadge, formatAgo } from './admin-pills'

type Row = RouterOutputs['instanceAdmin']['listOperations']['rows'][number]
const key = 'instanceAdmin.operations'

// (mockup admin-05) — the columns of the Opérations list and its ⋯ menu.
export function useOperationColumns(): DataTableColumn<Row>[] {
	const { t } = useTranslation()
	return [
		{
			key: 'name',
			header: t(`${key}.columns.name`),
			cell: (row) => (
				<Link
					to="/instance-admin/operations/$operationId"
					params={{ operationId: row.id }}
					className="font-medium text-foreground hover:underline"
				>
					{row.name}
				</Link>
			),
		},
		{
			key: 'status',
			header: t(`${key}.columns.status`),
			cell: (row) => <OperationStatusBadge status={row.status} />,
		},
		{
			key: 'type',
			header: t(`${key}.columns.type`),
			cell: (row) => <OperationTypeBadge type={row.operationType} />,
		},
		{
			key: 'owningOrganization',
			header: t(`${key}.columns.owningOrganization`),
			cell: (row) => row.owningOrganizationName ?? '—',
		},
		{
			key: 'members',
			header: t(`${key}.columns.members`),
			kind: 'number',
			cell: (row) => row.memberCount,
		},
		{
			key: 'assets',
			header: t(`${key}.columns.assets`),
			kind: 'number',
			cell: (row) => row.assetCount,
		},
		{
			key: 'lastActivity',
			header: t(`${key}.columns.lastActivity`),
			kind: 'number',
			cell: (row) => formatAgo(t, row.lastActivityAt, `${key}.never`),
		},
	]
}

export function OperationMenu({ row }: { row: Row }) {
	const { t } = useTranslation()
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					variant="ghost"
					size="icon-xs"
					aria-label={t(`${key}.menu.trigger`, { name: row.name })}
				>
					<MoreHorizontal />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				<DropdownMenuItem asChild>
					<Link to="/instance-admin/operations/$operationId" params={{ operationId: row.id }}>
						{t(`${key}.menu.openFiche`)}
					</Link>
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	)
}
