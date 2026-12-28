import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmDeleteDialog } from '@/components/confirm-delete-dialog'
import { RevokeSessionDialog } from '@/components/revoke-session-dialog'
import { SessionList } from '@/components/session-list'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'

export type MemberRow = RouterOutputs['organizationMember']['list'][number]
type SessionRow = RouterOutputs['session']['listMine'][number]

export function RemoveMemberDialog({
	member,
	organizationId,
	onOpenChange,
}: {
	member: MemberRow | null
	organizationId: string
	onOpenChange: (open: boolean) => void
}) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	const removeMember = useMutation(
		trpc.organizationMember.remove.mutationOptions({
			onSuccess: () => {
				queryClient.invalidateQueries({
					queryKey: trpc.organizationMember.list.queryKey({ organizationId }),
				})
				onOpenChange(false)
			},
		}),
	)

	return (
		<ConfirmDeleteDialog
			open={!!member}
			onOpenChange={onOpenChange}
			name={(member?.isAgent ? member.userName : member?.userEmail) ?? ''}
			isPending={removeMember.isPending}
			error={removeMember.error}
			onConfirm={() => member && removeMember.mutate({ organizationId, userId: member.userId })}
		/>
	)
}

// An Admin's view of one member's sessions, with the
// same revoke gesture "mes appareils" (sessions-section.tsx) offers the owner
// themselves. Admin-only: this specific action is reserved to the Admin.
export function MemberSessionsDialog({
	member,
	organizationId,
	onOpenChange,
}: {
	member: MemberRow | null
	organizationId: string
	onOpenChange: (open: boolean) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const [revokingSession, setRevokingSession] = useState<SessionRow | null>(null)

	const { data: sessions } = useQuery(
		trpc.session.listForOrganizationMember.queryOptions(
			{ organizationId, userId: member?.userId ?? '' },
			{ enabled: !!member },
		),
	)

	const revoke = useMutation(
		trpc.session.revokeForOrganizationMember.mutationOptions({
			onSuccess: () => {
				if (member) {
					queryClient.invalidateQueries({
						queryKey: trpc.session.listForOrganizationMember.queryKey({
							organizationId,
							userId: member.userId,
						}),
					})
				}
				setRevokingSession(null)
			},
		}),
	)

	return (
		<>
			<Dialog open={!!member} onOpenChange={onOpenChange}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>
							{t('organizationMembers.sessionsTitle', { name: member?.userName ?? '' })}
						</DialogTitle>
					</DialogHeader>
					<SessionList
						sessions={sessions ?? []}
						onRevoke={setRevokingSession}
						isRevoking={revoke.isPending}
					/>
				</DialogContent>
			</Dialog>
			<RevokeSessionDialog
				open={!!revokingSession}
				onOpenChange={(open) => !open && setRevokingSession(null)}
				isPending={revoke.isPending}
				onConfirm={() => {
					if (member && revokingSession) {
						revoke.mutate({
							organizationId,
							userId: member.userId,
							sessionId: revokingSession.id,
						})
					}
				}}
			/>
		</>
	)
}
