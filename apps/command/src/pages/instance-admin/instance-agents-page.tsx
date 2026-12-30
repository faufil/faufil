import { useQuery } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { DataTable } from '@/components/data-table'
import { Button } from '@/components/ui/button'
import { useTRPC } from '@/lib/trpc'

import { AdminPageHeader } from './admin-page-header'
import { AgentMenu } from './agent-columns'
import { useAgentTable } from './agent-list-columns'
import { useAgentActions } from './use-agent-actions'

const key = 'instanceAdmin.agents'

// Mockups agents-14 to agents-18: the Instance Manager creates an Agent, brings it into the
// Organizations they are Admin of, and connects a client with the key shown once.
export function InstanceAgentsPage() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { data: agents, isLoading } = useQuery(trpc.instanceAgent.list.queryOptions())
	const actions = useAgentActions()
	const { columns, empty } = useAgentTable(actions)

	return (
		<section className="flex flex-col gap-4">
			<AdminPageHeader
				title={t(`${key}.title`)}
				count={agents?.length}
				help={`${key}.help`}
				action={
					<Button onClick={actions.create}>
						<Plus aria-hidden />
						{t(`${key}.create.open`)}
					</Button>
				}
			/>
			{actions.isError && <p className="text-sm text-destructive">{t('common.mutationError')}</p>}
			{isLoading ? (
				<p className="text-sm text-muted-foreground">{t(`${key}.loading`)}</p>
			) : (
				<DataTable
					columns={columns}
					rows={agents ?? []}
					rowKey={(row) => row.userId}
					empty={empty}
					actions={(row) => <AgentMenu row={row} actions={actions} />}
					actionsLabel={t('instanceAdmin.table.actions')}
				/>
			)}
			{actions.dialogs}
		</section>
	)
}
