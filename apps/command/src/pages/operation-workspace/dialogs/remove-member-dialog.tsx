import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { ConfirmDeleteDialog } from '@/components/confirm-delete-dialog'
import { useInvalidateOnSuccess } from '@/hooks/use-invalidate-on-success'
import { useTRPC } from '@/lib/trpc'

import { useOperationWorkspace } from '../workspace-context'
import type { MemberRow } from './rows'

// Removing a person also takes them off their Moyen: the confirmation names it.
export function RemoveMemberDialog({
	member,
	operationId,
	onOpenChange,
}: {
	member: MemberRow | null
	operationId: string
	onOpenChange: (open: boolean) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.operationMember.list.queryKey({ operationId }))
	const { activeAssignments } = useOperationWorkspace()
	const assetName = activeAssignments?.find((a) => a.userId === member?.userId)?.assetName

	const removeMember = useMutation(
		trpc.operationMember.remove.mutationOptions({
			onSuccess: () => {
				invalidate()
				onOpenChange(false)
			},
		}),
	)

	return (
		<ConfirmDeleteDialog
			open={!!member}
			onOpenChange={onOpenChange}
			name={(member?.isAgent ? member.userName : member?.userEmail) ?? ''}
			detail={assetName && t('operationMembers.removeAlsoLeavesAsset', { assetName })}
			isPending={removeMember.isPending}
			error={removeMember.error}
			onConfirm={() => member && removeMember.mutate({ operationId, userId: member.userId })}
		/>
	)
}
