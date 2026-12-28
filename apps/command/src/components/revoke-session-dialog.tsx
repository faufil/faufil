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

// Shared between "mes appareils" (self-revoke) and an
// Organization Admin revoking a member's session: the copy is prescribed by the
// issue itself and must name what the gesture triggers rather than ask "are
// you sure?": *l'appareil perd l'accès immédiatement et effacera ses données
// locales à son prochain contact avec le serveur* (no
// instant remote wipe promised).
interface RevokeSessionDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	onConfirm: () => void
	isPending: boolean
}

export function RevokeSessionDialog({
	open,
	onOpenChange,
	onConfirm,
	isPending,
}: RevokeSessionDialogProps) {
	const { t } = useTranslation()

	return (
		<AlertDialog open={open} onOpenChange={onOpenChange}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{t('sessions.revokeConfirmTitle')}</AlertDialogTitle>
					<AlertDialogDescription>{t('sessions.revokeConfirmDescription')}</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
					<AlertDialogAction
						className={buttonVariants({ variant: 'destructive' })}
						disabled={isPending}
						onClick={(event) => {
							event.preventDefault()
							if (isPending) return
							onConfirm()
						}}
					>
						{t('sessions.revokeAction')}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}
