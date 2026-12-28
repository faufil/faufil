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

interface ConfirmDeleteDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	name: string
	onConfirm: () => void
	isPending: boolean
	// The failed mutation's `error`, so the operator sees why the dialog stays open.
	error?: unknown
	detail?: string
}

export function ConfirmDeleteDialog({
	open,
	onOpenChange,
	name,
	onConfirm,
	isPending,
	error,
	detail,
}: ConfirmDeleteDialogProps) {
	const { t } = useTranslation()

	return (
		<AlertDialog open={open} onOpenChange={guardOpenChangeWhilePending(isPending, onOpenChange)}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{t('common.deleteConfirmTitle', { name })}</AlertDialogTitle>
					<AlertDialogDescription>
						{detail} {t('common.deleteConfirmDescription')}
					</AlertDialogDescription>
				</AlertDialogHeader>
				<MutationErrorText error={error} />
				<AlertDialogFooter>
					<AlertDialogCancel disabled={isPending}>{t('common.cancel')}</AlertDialogCancel>
					<AlertDialogAction
						className={buttonVariants({ variant: 'destructive' })}
						disabled={isPending}
						// Radix's AlertDialogAction is a `Close` that dismisses on click;
						// preventDefault keeps the dialog open so isPending/error stay visible.
						onClick={(event) => {
							event.preventDefault()
							if (isPending) return
							onConfirm()
						}}
					>
						{isPending ? t('common.deleting') : t('common.delete')}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}
