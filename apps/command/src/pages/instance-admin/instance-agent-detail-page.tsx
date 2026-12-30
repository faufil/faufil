import { useQuery } from '@tanstack/react-query'
import { Link, getRouteApi } from '@tanstack/react-router'
import { Plug } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { QueryState } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'

import { formatAgo } from './admin-pills'
import { AgentAvatar, AgentStateBadge, createdLine } from './agent-columns'
import { AccessCard, DisableCard, KeyCard, RecentActionsCard } from './agent-fiche-cards'
import { type AgentSummary, useAgentActions } from './use-agent-actions'

type Detail = RouterOutputs['instanceAgent']['get']
const routeApi = getRouteApi('/app-layout/instance-admin/access/agents/$agentUserId')
const key = 'instanceAdmin.agents.fiche'

// (mockup agents-19) — an Agent's fiche: where it has access and with which
// Role, what it did lately, its key. Each opening is audited by the server
// (`instanceAgent.get`), fail-closed like a user's fiche.
export function InstanceAgentDetailPage() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { agentUserId } = routeApi.useParams()
	const { data, isLoading, isError, refetch } = useQuery(
		trpc.instanceAgent.get.queryOptions({ userId: agentUserId }),
	)

	return (
		<section className="flex flex-col gap-4">
			<Link to="/instance-admin/access/agents" className="w-fit text-sm text-primary">
				← {t('instanceAdmin.agents.title')}
			</Link>
			{isLoading || isError || !data ? (
				<QueryState
					isLoading={isLoading}
					isError={isError}
					onRetry={() => void refetch()}
					isEmpty={!data}
					loadingLabel={t('instanceAdmin.agents.loading')}
					errorLabel={t(`${key}.loadError`)}
					emptyLabel={t(`${key}.notFound`)}
				/>
			) : (
				<AgentFiche agent={data} />
			)}
		</section>
	)
}

function summaryOf(agent: Detail): AgentSummary {
	return {
		userId: agent.userId,
		name: agent.name,
		lastUsedAt: agent.lastUsedAt,
		organizations: agent.organizations.flatMap((org) =>
			org.id && org.name && org.role ? [{ id: org.id, name: org.name, role: org.role }] : [],
		),
	}
}

function AgentFiche({ agent }: { agent: Detail }) {
	const { t, i18n } = useTranslation()
	const actions = useAgentActions()
	const summary = summaryOf(agent)
	const facts = [
		createdLine(t, agent, i18n.language),
		agent.lastUsedAt
			? t(`${key}.lastCall`, { age: formatAgo(t, agent.lastUsedAt) })
			: t(`${key}.noCall`),
	]

	return (
		<>
			<header className="flex flex-wrap items-center gap-4">
				<AgentAvatar disabled={agent.disabled} large />
				<div className="flex min-w-0 flex-1 flex-col gap-0.5">
					<div className="flex flex-wrap items-center gap-2">
						<h1 className="font-heading truncate text-2xl font-semibold">{agent.name}</h1>
						<AgentStateBadge disabled={agent.disabled} />
					</div>
					<p className="text-sm text-muted-foreground">{facts.join(' · ')}</p>
				</div>
				{!agent.disabled && (
					<Button variant="outline" onClick={() => actions.connect(summary)}>
						<Plug aria-hidden />
						{t('instanceAdmin.agents.menu.connect')}
					</Button>
				)}
				<Button variant="ghost" onClick={() => actions.rename(summary)}>
					{t(`${key}.rename`)}
				</Button>
			</header>
			{actions.isError && <p className="text-sm text-destructive">{t('common.mutationError')}</p>}

			<div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
				<div className="flex flex-col gap-4">
					<AccessCard agent={agent} onJoin={() => actions.join(summary)} />
					<RecentActionsCard agent={agent} />
				</div>
				<div className="flex flex-col gap-4">
					<KeyCard
						agent={agent}
						pending={actions.pending}
						onNewKey={() => actions.newKey(summary)}
					/>
					<DisableCard
						agent={agent}
						pending={actions.pending}
						onDisable={() => actions.askDisable(summary)}
						onEnable={() => actions.enable(summary)}
					/>
				</div>
			</div>
			{actions.dialogs}
		</>
	)
}
