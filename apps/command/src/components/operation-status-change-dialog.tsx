import { Clock } from 'lucide-react'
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
import {
	type OperationStatusTransition,
	statusConfirmCopyKey,
} from '@/lib/operation-status-confirm'

import { type CloseWarnings, OperationCloseWarnings } from './operation-close-warnings'
import { type TrialOpening, TrialOpeningNotice } from './trial-opening-notice'

interface OperationStatusChangeDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	transition: OperationStatusTransition
	isPending: boolean
	onConfirm: () => void
	trialOpening?: TrialOpening | null // A trial Operation about to open
	closeWarnings?: CloseWarnings | null // What is still running at the closure
}

// Every status change asks for a confirmation naming what it triggers on the field
// side, shared by the header and Paramètres. CLOSED is destructive. Copy: operation-status-confirm.ts.
export function OperationStatusChangeDialog({
	open,
	onOpenChange,
	transition,
	isPending,
	onConfirm,
	trialOpening,
	closeWarnings,
}: OperationStatusChangeDialogProps) {
	const { t } = useTranslation()
	const destructive = transition.to === 'CLOSED'
	const copyKey = statusConfirmCopyKey(transition)
	const copy = (part: string) => t(`operations.statusChangeConfirm.${copyKey}.${part}`)
	const opening = transition.from === 'PREPARING' ? trialOpening : null

	return (
		<AlertDialog open={open} onOpenChange={onOpenChange}>
			<AlertDialogContent>
				<AlertDialogHeader>
					{opening && <Clock aria-hidden="true" className="size-8 text-primary" />}
					<AlertDialogTitle>{copy('title')}</AlertDialogTitle>
					{opening && <TrialOpeningNotice opening={opening} />}
					<AlertDialogDescription>{copy('description')}</AlertDialogDescription>
					{destructive && closeWarnings && <OperationCloseWarnings warnings={closeWarnings} />}
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>{t(opening ? 'common.later' : 'common.cancel')}</AlertDialogCancel>
					<AlertDialogAction
						className={destructive ? buttonVariants({ variant: 'destructive' }) : undefined}
						disabled={isPending}
						onClick={(event) => {
							event.preventDefault()
							if (isPending) return
							onConfirm()
						}}
					>
						{copy('action')}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}
