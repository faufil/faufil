import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CancelInvitationDialog } from '@/components/cancel-invitation-dialog'
import { OperationRoleBadge } from '@/components/operation-role-badge'
import { Button } from '@/components/ui/button'
import { useInvalidateOnSuccess } from '@/hooks/use-invalidate-on-success'
import { useTRPC } from '@/lib/trpc'

import type { InvitationRow } from './rows'

// A pending e-mail invitation in the "Invitations et QR codes" tab: "Renvoyer"
// sends the e-mail again, "Annuler" cancels it after a confirmation.
export function PendingInvitationRow({
	invitation,
	operationId,
	canManage,
}: {
	invitation: InvitationRow
	operationId: string
	canManage: boolean
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.operationInvitation.list.queryKey({ operationId }))
	const [cancelling, setCancelling] = useState(false)

	const resend = useMutation(
		trpc.operationInvitation.resend.mutationOptions({ onSuccess: invalidate }),
	)
	const cancel = useMutation(
		trpc.operationInvitation.cancel.mutationOptions({
			onSuccess: () => {
				invalidate()
				setCancelling(false)
			},
		}),
	)

	return (
		<>
			<div className="flex items-center gap-2">
				<span className="font-medium">{invitation.email}</span>
				<span className="text-xs text-muted-foreground">{t('operationMembers.pending')}</span>
				<OperationRoleBadge role={invitation.role} />
			</div>
			{canManage && (
				<div className="flex items-center gap-2">
					<Button
						size="sm"
						variant="outline"
						disabled={resend.isPending}
						onClick={() => resend.mutate({ id: invitation.id })}
					>
						{t('operationMembers.resend')}
					</Button>
					<Button size="sm" variant="ghost" onClick={() => setCancelling(true)}>
						{t('operationMembers.cancelInvitation')}
					</Button>
				</div>
			)}
			<CancelInvitationDialog
				open={cancelling}
				onOpenChange={setCancelling}
				email={invitation.email}
				labels={{
					title: t('operationMembers.cancelInvitationTitle'),
					description: t('operationMembers.cancelInvitationDescription'),
					keep: t('operationMembers.keepInvitation'),
					confirm: t('operationMembers.confirmCancelInvitation'),
				}}
				onConfirm={() => cancel.mutate({ id: invitation.id })}
				isPending={cancel.isPending}
				error={cancel.error}
			/>
		</>
	)
}
