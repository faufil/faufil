import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import type { DataTableColumn } from '@/components/data-table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

import { formatAgo } from './admin-pills'
import { AgentAvatar, type AgentRow, createdLine } from './agent-columns'
import { EmptyWithAction } from './empty-with-action'
import { StateDot } from './state-dot'
import type { useAgentActions } from './use-agent-actions'
import { UserOrganizations } from './user-organizations-cell'

type Actions = ReturnType<typeof useAgentActions>
const key = 'instanceAdmin.agents'

// One Role everywhere is written out. Different Roles read « Selon l'Organisation », each
// Organization and its Role on hover and on keyboard focus.
function AgentRole({ organizations }: Pick<AgentRow, 'organizations'>) {
	const { t } = useTranslation()
	const roles = new Set(organizations.map((organization) => organization.role))
	const [only] = roles
	if (!only) return <span className="text-muted-foreground">{t(`${key}.none`)}</span>
	if (roles.size === 1) return <>{t(`common.role.${only}`)}</>
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<button
					type="button"
					className="w-fit cursor-default whitespace-nowrap rounded-sm text-left underline decoration-dotted underline-offset-4"
				>
					{t(`${key}.roleVaries`)}
				</button>
			</TooltipTrigger>
			<TooltipContent side="bottom" align="start" className="px-3 py-2">
				<ul className="flex flex-col gap-1 text-sm">
					{organizations.map((organization) => (
						<li key={organization.id}>
							{t(`${key}.roleIn`, {
								name: organization.name,
								role: t(`common.role.${organization.role}`),
							})}
						</li>
					))}
				</ul>
			</TooltipContent>
		</Tooltip>
	)
}

function AgentOrganizations({ row, actions }: { row: AgentRow; actions: Actions }) {
	const { t } = useTranslation()
	const list = (
		<UserOrganizations
			user={{ organizationCount: row.organizations.length, organizations: row.organizations }}
		/>
	)
	if (row.organizations.length > 0 || row.disabled) return list
	return (
		<span className="flex flex-col items-start">
			{list}
			<button
				type="button"
				className="w-fit text-xs text-primary underline"
				onClick={() => actions.join(row)}
			>
				{t(`${key}.menu.join`)}
			</button>
		</span>
	)
}

// (mockup admin 12) — Agent, Organisations, Rôle, Accès, État, Dernière activité, and the
// row of an empty list.
export function useAgentTable(actions: Actions): {
	columns: DataTableColumn<AgentRow>[]
	empty: ReactNode
} {
	const { t, i18n } = useTranslation()
	const empty = (
		<EmptyWithAction
			text={t(`${key}.empty`)}
			action={t(`${key}.create.open`)}
			onAction={actions.create}
		/>
	)
	const columns: DataTableColumn<AgentRow>[] = [
		{
			key: 'agent',
			header: t(`${key}.columns.agent`),
			cell: (row) => (
				<span className="flex items-center gap-3">
					<AgentAvatar disabled={row.disabled} />
					<span className="flex min-w-0 flex-col">
						<Link
							to="/instance-admin/access/agents/$agentUserId"
							params={{ agentUserId: row.userId }}
							className={cn(
								'truncate font-medium hover:underline',
								row.disabled ? 'text-muted-foreground' : 'text-foreground',
							)}
						>
							{row.name}
						</Link>
						<span className="truncate text-xs text-muted-foreground">
							{createdLine(t, row, i18n.language, 'long')}
						</span>
					</span>
				</span>
			),
		},
		{
			key: 'organizations',
			header: t(`${key}.columns.organizations`),
			cell: (row) => <AgentOrganizations row={row} actions={actions} />,
		},
		{
			key: 'role',
			header: t(`${key}.columns.role`),
			cell: (row) => <AgentRole organizations={row.organizations} />,
		},
		{
			key: 'access',
			header: t(`${key}.columns.access`),
			cell: (row) =>
				row.operationCount === 0 ? (
					<span className="text-muted-foreground">{t(`${key}.none`)}</span>
				) : (
					<span className="whitespace-nowrap">
						{t(`${key}.operationCount`, { count: row.operationCount })}
					</span>
				),
		},
		{
			key: 'state',
			header: t(`${key}.columns.state`),
			cell: (row) => (
				<StateDot
					on={!row.disabled}
					label={t(row.disabled ? `${key}.disabledBadge` : `${key}.enabledBadge`)}
				/>
			),
		},
		{
			key: 'lastUsed',
			header: t(`${key}.columns.lastUsed`),
			kind: 'number',
			className: 'whitespace-nowrap',
			cell: (row) => formatAgo(t, row.lastUsedAt, `${key}.never`),
		},
	]
	return { columns, empty }
}
