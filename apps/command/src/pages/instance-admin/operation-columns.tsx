import { Link } from '@tanstack/react-router'
import { MoreHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { DataTableColumn } from '@/components/data-table'
import { ParticipantStack } from '@/components/participant-stack'
import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { RouterOutputs } from '@/lib/trpc'

import { formatAgo } from './admin-pills'
import { FreshAssetsCell, OperationNameCell, OwningOrganizationCell } from './operation-cells'

export type Row = RouterOutputs['instanceAdmin']['listOperations']['rows'][number]
const key = 'instanceAdmin.operations'

// The columns of the Opérations page and of the « Opérations ouvertes » block (mockups 01, 07).
// Only a training Operation carries a badge; « Moyens à jour » is « sans objet » unless open.
export function useOperationColumns(): DataTableColumn<Row>[] {
	const { t } = useTranslation()
	return [
		{
			key: 'name',
			header: t(`${key}.columns.name`),
			cell: (row) => <OperationNameCell row={row} />,
		},
		{
			key: 'owningOrganization',
			header: t(`${key}.columns.owningOrganization`),
			cell: (row) => <OwningOrganizationCell row={row} />,
		},
		{
			key: 'participants',
			header: t(`${key}.columns.participants`),
			cell: (row) => <ParticipantStack people={row.participants} total={row.participantCount} />,
		},
		{
			key: 'freshAssets',
			header: t(`${key}.columns.freshAssets`),
			cell: (row) => <FreshAssetsCell row={row} />,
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
