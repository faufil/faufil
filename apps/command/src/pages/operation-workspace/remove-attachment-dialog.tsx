import { useTranslation } from 'react-i18next'

import { type MessageAttachment, isImageAttachmentType } from '@faufil/domain'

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

// « Retirer cette image ? Définitif, pour tout le monde. » Same behaviour as
// ConfirmDeleteDialog (stays open while pending, says why it failed), with the
// wording the Messages mockup asks for. An alert dialog puts the first focus on « Annuler ».
export function RemoveAttachmentDialog({
	attachment,
	onConfirm,
	onClose,
	isPending,
	error,
	onCloseAutoFocus,
}: {
	attachment: MessageAttachment | null
	onConfirm: (attachment: MessageAttachment) => void
	onClose: () => void
	isPending: boolean
	error?: unknown
	// After a removal its trigger is gone: the provider picks where the focus goes.
	onCloseAutoFocus: (event: Event) => void
}) {
	const { t } = useTranslation()
	const kind = attachment && !isImageAttachmentType(attachment.mimeType) ? 'document' : 'image'
	const onOpenChange = (open: boolean) => (open ? null : onClose())
	return (
		<AlertDialog
			open={attachment !== null}
			onOpenChange={guardOpenChangeWhilePending(isPending, onOpenChange)}
		>
			<AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
				<AlertDialogHeader>
					<AlertDialogTitle>{t(`workspace.messages.files.confirmRemove.${kind}`)}</AlertDialogTitle>
					<AlertDialogDescription>
						{t('workspace.messages.files.confirmRemove.description')}
					</AlertDialogDescription>
				</AlertDialogHeader>
				<MutationErrorText error={error} />
				<AlertDialogFooter>
					<AlertDialogCancel disabled={isPending}>{t('common.cancel')}</AlertDialogCancel>
					<AlertDialogAction
						className={buttonVariants({ variant: 'destructive' })}
						disabled={isPending}
						onClick={(event) => {
							event.preventDefault()
							if (!isPending && attachment) onConfirm(attachment)
						}}
					>
						{t('workspace.messages.files.confirmRemove.confirm')}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}
