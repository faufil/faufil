import { useTranslation } from 'react-i18next'

import { DataTable } from '@/components/data-table'
import type { RouterOutputs } from '@/lib/trpc'

import { MemberPerson } from './admin-person'
import { formatAgo } from './admin-pills'

type Detail = NonNullable<RouterOutputs['instanceAdmin']['getOrganization']>

// The tables of an Organisation's fiche: its members here, its Operations in
// owned-operations-table.tsx.
export function TableTitle({ title, count }: { title: string; count: number }) {
	return (
		<h2 className="flex items-baseline gap-2 font-semibold">
			{title}
			<span className="text-sm font-normal tabular-nums text-muted-foreground">{count}</span>
		</h2>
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
