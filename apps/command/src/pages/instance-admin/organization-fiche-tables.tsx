import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { DataTable } from '@/components/data-table'
import type { RouterOutputs } from '@/lib/trpc'

import { MemberPerson } from './admin-person'
import { OperationStatusBadge, formatAgo } from './admin-pills'

type Detail = NonNullable<RouterOutputs['instanceAdmin']['getOrganization']>

// (mockup admin-03): an Organisation's fiche: its members, and the Operations it owns.
function TableTitle({ title, count }: { title: string; count: number }) {
	return (
		<h3 className="flex items-baseline gap-2 font-semibold">
			{title}
			<span className="text-sm font-normal tabular-nums text-muted-foreground">{count}</span>
		</h3>
	)
}

export function MembersTable({ members }: { members: Detail['members'] }) {
	const { t } = useTranslation()
	const key = 'instanceAdmin.organizations.detail'
	return (
		<section className="flex flex-col gap-2">
			<TableTitle title={t(`${key}.members`)} count={members.length} />
			<DataTable
				rows={members}
				rowKey={(member) => member.userId}
				empty={t(`${key}.noMembers`)}
				columns={[
					{
						key: 'name',
						header: t(`${key}.memberColumns.name`),
						cell: (member) => <MemberPerson member={member} withEmail />,
					},
					{
						key: 'role',
						header: t(`${key}.memberColumns.role`),
						cell: (member) => t(`common.role.${member.role}`),
					},
					{
						key: 'lastSession',
						header: t(`${key}.memberColumns.lastSession`),
						kind: 'number',
						cell: (member) => formatAgo(t, member.lastSessionAt, `${key}.never`),
					},
				]}
			/>
		</section>
	)
}

export function OwnedOperationsTable({ operations }: { operations: Detail['operations'] }) {
	const { t } = useTranslation()
	const key = 'instanceAdmin.organizations.detail'
	return (
		<section className="flex flex-col gap-2">
			<TableTitle title={t(`${key}.operations`)} count={operations.length} />
			<DataTable
				rows={operations}
				rowKey={(operation) => operation.id}
				empty={t(`${key}.noOperations`)}
				columns={[
					{
						key: 'name',
						header: t(`${key}.operationColumns.name`),
						cell: (operation) => (
							<Link
								to="/instance-admin/operations/$operationId"
								params={{ operationId: operation.id }}
								className="font-medium text-foreground hover:underline"
							>
								{operation.name}
							</Link>
						),
					},
					{
						key: 'status',
						header: t(`${key}.operationColumns.status`),
						cell: (operation) => <OperationStatusBadge status={operation.status} />,
					},
					{
						key: 'members',
						header: t(`${key}.operationColumns.members`),
						kind: 'number',
						cell: (operation) => operation.memberCount,
					},
				]}
			/>
		</section>
	)
}
