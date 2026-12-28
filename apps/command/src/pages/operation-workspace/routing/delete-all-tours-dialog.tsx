import { useTranslation } from 'react-i18next'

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

export function DeleteAllToursDialog({
	open,
	onOpenChange,
	pending,
	onConfirm,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	pending: boolean
	onConfirm: () => void
}) {
	const { t } = useTranslation()
	return (
		<AlertDialog open={open} onOpenChange={onOpenChange}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{t('workspace.routing.deleteAllTitle')}</AlertDialogTitle>
					<AlertDialogDescription>
						{t('workspace.routing.deleteAllDescription')}
					</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
					<AlertDialogAction
						className={buttonVariants({ variant: 'destructive' })}
						disabled={pending}
						onClick={onConfirm}
					>
						{t('workspace.routing.deleteAll')}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}
