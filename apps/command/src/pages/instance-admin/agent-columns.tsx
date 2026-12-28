import { Link } from '@tanstack/react-router'
import { Ban, Bot, History, IdCard, MoreHorizontal, Plug, Power } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { DataTableColumn } from '@/components/data-table'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { RouterOutputs } from '@/lib/trpc'
import { cn } from '@/lib/utils'

import { RED, formatAgo } from './admin-pills'
import type { useAgentActions } from './use-agent-actions'

export type AgentRow = RouterOutputs['instanceAgent']['list'][number]
type Actions = ReturnType<typeof useAgentActions>
const key = 'instanceAdmin.agents'

export function AgentAvatar({ disabled, large }: { disabled: boolean; large?: boolean }) {
	return (
		<span
			className={cn(
				'flex shrink-0 items-center justify-center rounded-lg bg-warning/25 text-foreground',
				large ? 'size-11' : 'size-8',
				disabled && 'opacity-50',
			)}
		>
			<Bot className={large ? 'size-5' : 'size-4'} aria-hidden />
		</span>
	)
}

export function AgentStateBadge({ disabled }: { disabled: boolean }) {
	const { t } = useTranslation()
	return disabled ? (
		<Badge variant="outline" className={RED}>
			<Ban className="size-3" aria-hidden />
			{t(`${key}.disabledBadge`)}
		</Badge>
	) : (
		<Badge variant="outline" className="border-transparent bg-primary-50 text-primary-700">
			{t(`${key}.enabledBadge`)}
		</Badge>
	)
}

export function createdLine(
	t: (key: string, options?: Record<string, unknown>) => string,
	agent: Pick<AgentRow, 'createdByName' | 'createdAt'>,
	language: string,
): string {
	const date = new Date(agent.createdAt).toLocaleDateString(language, {
		day: 'numeric',
		month: 'short',
	})
	return agent.createdByName
		? t(`${key}.createdByOn`, { name: agent.createdByName, date })
		: t(`${key}.createdOn`, { date })
}

// (mockup agents-14) — Agent, Accès, Dernière activité.
export function useAgentColumns(actions: Actions): DataTableColumn<AgentRow>[] {
	const { t, i18n } = useTranslation()
	return [
		{
			key: 'agent',
			header: t(`${key}.columns.agent`),
			cell: (row) => (
				<span className="flex items-center gap-3">
					<AgentAvatar disabled={row.disabled} />
					<span className="flex min-w-0 flex-col">
						<span className="flex items-center gap-2">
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
							{row.disabled && <AgentStateBadge disabled />}
						</span>
						<span className="truncate text-xs text-muted-foreground">
							{createdLine(t, row, i18n.language)}
						</span>
					</span>
				</span>
			),
		},
		{
			key: 'access',
			header: t(`${key}.columns.access`),
			cell: (row) =>
				row.organizations.length === 0 ? (
					<span className="flex flex-col">
						<span className="text-muted-foreground">{t(`${key}.noOrganization`)}</span>
						{!row.disabled && (
							<button
								type="button"
								className="w-fit text-xs text-primary underline"
								onClick={() => actions.join(row)}
							>
								{t(`${key}.menu.join`)}
							</button>
						)}
					</span>
				) : (
					<span className="flex flex-col">
						<span>
							{row.organizations
								.map((org) => `${org.name} · ${t(`common.role.${org.role}`)}`)
								.join(', ')}
						</span>
						<span className="text-xs text-muted-foreground">
							{t(`${key}.operationCount`, { count: row.operationCount })}
						</span>
					</span>
				),
		},
		{
			key: 'lastUsed',
			header: t(`${key}.columns.lastUsed`),
			cell: (row) => formatAgo(t, row.lastUsedAt, `${key}.never`),
		},
	]
}

export function AgentMenu({ row, actions }: { row: AgentRow; actions: Actions }) {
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
			<DropdownMenuContent align="end" className="min-w-56">
				<DropdownMenuLabel>{row.name}</DropdownMenuLabel>
				<DropdownMenuItem asChild>
					<Link
						to="/instance-admin/access/agents/$agentUserId"
						params={{ agentUserId: row.userId }}
					>
						<IdCard aria-hidden />
						{t(`${key}.menu.open`)}
					</Link>
				</DropdownMenuItem>
				{row.disabled ? (
					<DropdownMenuItem disabled={actions.pending} onSelect={() => actions.enable(row)}>
						<Power aria-hidden />
						{t(`${key}.menu.enable`)}
					</DropdownMenuItem>
				) : (
					<>
						<DropdownMenuItem onSelect={() => actions.connect(row)}>
							<Plug aria-hidden />
							{t(`${key}.menu.connect`)}
						</DropdownMenuItem>
						<DropdownMenuItem disabled={actions.pending} onSelect={() => actions.newKey(row)}>
							<History aria-hidden />
							{t(`${key}.menu.newKey`)}
						</DropdownMenuItem>
						<DropdownMenuSeparator />
						<DropdownMenuItem variant="destructive" onSelect={() => actions.askDisable(row)}>
							<Power aria-hidden />
							{t(`${key}.menu.disable`)}
						</DropdownMenuItem>
					</>
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	)
}
