import { useQuery } from '@tanstack/react-query'

import { canManageFakeMoyens } from '@/lib/fake-moyens'
import { useTRPC } from '@/lib/trpc'

import { SelfPromotePrompt } from './dialogs/self-promote'
import { OverviewSection } from './parametres-overview-section'
import { canSetUp } from './parametres-pending'
import { useOperationWorkspace } from './workspace-context'

export function ParametresOverviewRoute() {
	const ws = useOperationWorkspace()
	const trpc = useTRPC()
	// Same cache entry as the workspace's; its loading state keeps "Inviter" from flashing.
	const list = trpc.operationInvitation.list.queryOptions
	const options = list({ operationId: ws.operationId }, { enabled: ws.canManageOps })
	const { isLoading: invitationsLoading } = useQuery(options)
	if (!ws.operation) return null

	// An Organization Admin who isn't a member yet gets the way in.
	if (ws.canSelfPromote && ws.operation.owningOrganizationId) {
		return (
			<SelfPromotePrompt
				operationId={ws.operationId}
				organizationId={ws.operation.owningOrganizationId}
			/>
		)
	}

	const { members, assetTypes, poiTypes, zoneTypes } = ws
	if (!members || !assetTypes || !poiTypes || !zoneTypes) return null
	if (ws.assetsLoading || ws.teamsLoading || invitationsLoading) return null

	return (
		<OverviewSection
			operation={ws.operation}
			members={members}
			currentUserId={ws.currentUserId}
			invitations={ws.invitations}
			joinLinks={ws.joinLinks}
			assets={ws.assets ?? []}
			teamCount={ws.teams?.length ?? 0}
			typeCounts={{
				assetTypes: assetTypes.length,
				poiTypes: poiTypes.length,
				zoneTypes: zoneTypes.length,
			}}
			showPending={canSetUp(ws)}
			showFauxMoyens={canManageFakeMoyens(ws.operation, ws.canManageOps)}
		/>
	)
}
