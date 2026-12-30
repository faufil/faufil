import { Link } from '@tanstack/react-router'
import { Ban, Bot, History, IdCard, MoreHorizontal, Plug, Power } from 'lucide-react'
import { useTranslation } from 'react-i18next'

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

import { RED } from './admin-pills'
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
	month: 'short' | 'long' = 'short',
): string {
	const date = new Date(agent.createdAt).toLocaleDateString(language, { day: 'numeric', month })
	return agent.createdByName
		? t(`${key}.createdByOn`, { name: agent.createdByName, date })
		: t(`${key}.createdOn`, { date })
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
