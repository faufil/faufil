import type { OrganizationRole } from '@faufil/domain'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { useTRPC } from '@/lib/trpc'

import {
	type AgentRef,
	CreateAgentDialog,
	DisableAgentDialog,
	JoinOrganizationsDialog,
	RenameAgentDialog,
} from './agent-dialogs'
import { ConnectAgentDialog, type ConnectTarget } from './connect-agent-dialog'

export interface AgentSummary extends AgentRef {
	lastUsedAt: Date | string | null
	organizations: readonly { id: string; name: string; role: OrganizationRole }[]
}

// What the ⋯ of the list and the fiche's buttons do, and the dialogs behind them.
// After « Nouvelle clé » the key goes straight into « Brancher », where it shows once.
export function useAgentActions() {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const [creating, setCreating] = useState(false)
	const [connecting, setConnecting] = useState<(ConnectTarget & { summary: AgentSummary }) | null>(
		null,
	)
	const [disabling, setDisabling] = useState<AgentRef | null>(null)
	const [joining, setJoining] = useState<AgentSummary | null>(null)
	const [renaming, setRenaming] = useState<AgentRef | null>(null)

	const invalidate = () => {
		void queryClient.invalidateQueries({ queryKey: trpc.instanceAgent.list.queryKey() })
		void queryClient.invalidateQueries({ queryKey: trpc.instanceAgent.get.queryKey() })
	}

	const rotate = useMutation(
		trpc.instanceAgent.rotateKey.mutationOptions({ onSuccess: invalidate }),
	)
	const disable = useMutation(
		trpc.instanceAgent.disable.mutationOptions({
			onSuccess: () => {
				setDisabling(null)
				invalidate()
			},
		}),
	)
	const enable = useMutation(trpc.instanceAgent.enable.mutationOptions({ onSuccess: invalidate }))

	function newKey(agent: AgentSummary) {
		rotate.mutate(
			{ agentUserId: agent.userId },
			{
				onSuccess: (rotated) =>
					setConnecting({
						...agent,
						summary: agent,
						key: rotated.key,
						lastUsedAt: rotated.lastUsedAt,
					}),
			},
		)
	}

	const dialogs = (
		<>
			<CreateAgentDialog
				open={creating}
				onOpenChange={setCreating}
				onCreated={(target) => {
					setCreating(false)
					invalidate()
					setConnecting({
						...target,
						summary: {
							userId: target.userId,
							name: target.name,
							lastUsedAt: null,
							organizations: [],
						},
					})
				}}
			/>
			<ConnectAgentDialog
				target={connecting}
				onClose={() => setConnecting(null)}
				onNewKey={() => connecting && newKey(connecting.summary)}
				newKeyPending={rotate.isPending}
			/>
			<DisableAgentDialog
				agent={disabling}
				pending={disable.isPending}
				isError={disable.isError}
				onClose={() => setDisabling(null)}
				onConfirm={(agent) => disable.mutate({ agentUserId: agent.userId })}
			/>
			<JoinOrganizationsDialog
				agent={joining}
				memberOf={joining?.organizations.map((org) => org.id) ?? []}
				onClose={() => setJoining(null)}
				onJoined={invalidate}
			/>
			<RenameAgentDialog
				agent={renaming}
				onClose={() => setRenaming(null)}
				onRenamed={invalidate}
			/>
		</>
	)

	return {
		create: () => setCreating(true),
		connect: (agent: AgentSummary) => setConnecting({ ...agent, summary: agent, key: null }),
		newKey,
		askDisable: (agent: AgentRef) => {
			disable.reset()
			setDisabling(agent)
		},
		enable: (agent: AgentRef) => enable.mutate({ agentUserId: agent.userId }),
		join: setJoining,
		rename: setRenaming,
		pending: rotate.isPending || enable.isPending,
		isError: rotate.isError || enable.isError,
		dialogs,
	}
}
