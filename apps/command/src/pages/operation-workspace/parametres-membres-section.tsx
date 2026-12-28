import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Tabs, TabsContent } from '@/components/ui/tabs'
import { UnderlineTabsList, UnderlineTabsTrigger } from '@/components/underline-tabs'
import { useInvalidateOnSuccess } from '@/hooks/use-invalidate-on-success'
import { useTRPC } from '@/lib/trpc'

import {
	type InvitationRow,
	type JoinLinkRow,
	type MemberRow,
	type OperationRow,
	type ParticipatingOrganizationRow,
	type PublicLinkRow,
	RemoveMemberDialog,
} from './dialogs'
import { SelfPromotePrompt } from './dialogs/self-promote'
import { InvitationsTab } from './invitations-tab'
import { OperationMembersTable, moyenLookup } from './operation-members-table'
import { participantsOf } from './parametres-overview'
import { useEquipesRealtime } from './use-equipes-realtime'
import { useOperationWorkspace } from './workspace-context'

interface MembresSectionProps {
	operation: OperationRow
	organizationId: string | null
	members: MemberRow[] | undefined
	invitations: InvitationRow[] | undefined
	joinLinks: JoinLinkRow[] | undefined
	publicLinks: PublicLinkRow[] | undefined
	organizations: ParticipatingOrganizationRow[] | undefined
	currentUserId: string | undefined
	myMembership: MemberRow | null
	canManageOps: boolean
	isOperationAdmin: boolean
	canSelfPromote: boolean
}

export function MembresSection({
	operation,
	organizationId,
	members,
	invitations,
	joinLinks,
	publicLinks,
	organizations,
	currentUserId,
	myMembership,
	canManageOps,
	isOperationAdmin,
	canSelfPromote,
}: MembresSectionProps) {
	const { t } = useTranslation()
	const [removingMember, setRemovingMember] = useState<MemberRow | null>(null)
	const moyenOf = useMoyenOf(operation.id)

	return (
		<div className="flex max-w-5xl flex-col gap-3">
			{canSelfPromote && organizationId && (
				<SelfPromotePrompt operationId={operation.id} organizationId={organizationId} />
			)}

			<Tabs defaultValue="people" className="gap-4">
				<UnderlineTabsList>
					<UnderlineTabsTrigger value="people" count={participantsOf(members ?? []).length}>
						{t('operationMembers.tabPeople')}
					</UnderlineTabsTrigger>
					<UnderlineTabsTrigger
						value="invitations"
						count={(joinLinks?.length ?? 0) + (invitations?.length ?? 0)}
					>
						{t('operationMembers.tabInvitations')}
					</UnderlineTabsTrigger>
				</UnderlineTabsList>
				<TabsContent value="people" className="flex flex-col gap-3">
					<OperationMembersTable
						operationId={operation.id}
						members={members ?? []}
						organizationName={(id) => organizations?.find((org) => org.id === id)?.name ?? null}
						moyenOf={moyenOf}
						currentUserId={currentUserId}
						myMembership={myMembership}
						onRemove={setRemovingMember}
					/>
				</TabsContent>
				<TabsContent value="invitations" className="flex flex-col gap-3">
					<InvitationsTab
						operationId={operation.id}
						operationIsTraining={operation.type === 'TRAINING'}
						joinLinks={joinLinks}
						invitations={invitations}
						publicLinks={publicLinks}
						organizations={organizations}
						canManageOps={canManageOps}
						isOperationAdmin={isOperationAdmin}
					/>
				</TabsContent>
			</Tabs>

			<RemoveMemberDialog
				member={removingMember}
				operationId={operation.id}
				onOpenChange={(open) => !open && setRemovingMember(null)}
			/>
		</div>
	)
}

// The Moyen column of each person. It follows an Assignment made elsewhere
// (another App PC, a field crew) without a reload: the Équipes panel's realtime
// listener isn't mounted under Paramètres.
function useMoyenOf(operationId: string) {
	const { activeAssignments, assets, assetTypes } = useOperationWorkspace()
	const trpc = useTRPC()
	useEquipesRealtime({
		operationId,
		invalidateAssets: useInvalidateOnSuccess(trpc.asset.list.queryKey({ operationId })),
		invalidateTeams: useInvalidateOnSuccess(trpc.team.list.queryKey({ operationId })),
		invalidateAssignments: useInvalidateOnSuccess(
			trpc.assignment.listActive.queryKey({ operationId }),
		),
	})
	return moyenLookup(activeAssignments ?? [], assets ?? [], assetTypes ?? [])
}
