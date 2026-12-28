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

import type { OperationAlerts } from './use-operation-alerts'

// « Lever » closes the Alerte for everyone: asked once more, in either layout.
export function AlertLiftDialog({ alerts }: { alerts: OperationAlerts }) {
	const { t } = useTranslation()
	return (
		<AlertDialog
			open={alerts.liftTarget !== null}
			onOpenChange={(open) => !open && alerts.setLiftTarget(null)}
		>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{t('workspace.alerts.liftConfirmTitle')}</AlertDialogTitle>
					<AlertDialogDescription>
						{t('workspace.alerts.liftConfirmDescription')}
					</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
					<AlertDialogAction
						disabled={alerts.liftPending}
						onClick={(event) => {
							event.preventDefault()
							alerts.confirmLift()
						}}
					>
						{t('workspace.alerts.lift')}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}
