import { useTranslation } from 'react-i18next'

import { MutationErrorText } from '@/components/mutation-error-text'
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { buttonVariants } from '@/components/ui/button'
import { guardOpenChangeWhilePending } from '@/lib/dialog-pending-guard'

// A pending invitation left with no way to withdraw it (a mistyped
// email, typically). Same AlertDialog shape as ConfirmDeleteDialog/
// RevokeSessionDialog, naming the invitee's email in the title per the issue.
// An Operation invitation passes its own wording in `labels`.
interface CancelInvitationDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	email: string
	onConfirm: () => void
	isPending: boolean
	error?: unknown
	labels?: { title: string; description: string; keep: string; confirm: string }
}

export function CancelInvitationDialog({
	open,
	onOpenChange,
	email,
	onConfirm,
	isPending,
	error,
	labels,
}: CancelInvitationDialogProps) {
	const { t } = useTranslation()
	const text = labels ?? {
		title: t('organizationMembers.cancelConfirmTitle', { email }),
		description: t('organizationMembers.cancelConfirmDescription'),
		keep: t('common.cancel'),
		confirm: t('organizationMembers.cancelInvitation'),
	}

	return (
		<AlertDialog open={open} onOpenChange={guardOpenChangeWhilePending(isPending, onOpenChange)}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{text.title}</AlertDialogTitle>
					<AlertDialogDescription>{text.description}</AlertDialogDescription>
				</AlertDialogHeader>
				<MutationErrorText error={error} />
				<AlertDialogFooter>
					<AlertDialogCancel disabled={isPending}>{text.keep}</AlertDialogCancel>
					<AlertDialogAction
						className={buttonVariants({ variant: 'destructive' })}
						disabled={isPending}
						onClick={(event) => {
							event.preventDefault()
							if (isPending) return
							onConfirm()
						}}
					>
						{text.confirm}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}
