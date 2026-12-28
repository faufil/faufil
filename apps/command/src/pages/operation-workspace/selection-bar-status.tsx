import { useState } from 'react'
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
import { DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu'

import type { SelectionBarActionsProps } from './selection-bar-actions'

// « Statut » of the selection bar, shared by the desktop's and the phone's.
type StatusOption = SelectionBarActionsProps['statuses'][number]

/** The statuses of « Statut », shared with the phone's bar. */
export function StatusMenuContent({
	statuses,
	onChoose,
}: { statuses: StatusOption[]; onChoose: (status: StatusOption) => void }) {
	return (
		<DropdownMenuContent side="top" className="w-auto whitespace-nowrap">
			{statuses.map((status) => (
				<DropdownMenuItem key={status.id} onSelect={() => onChoose(status)}>
					<span className="size-2 rounded-full" style={{ backgroundColor: status.color }} />
					{status.label}
				</DropdownMenuItem>
			))}
		</DropdownMenuContent>
	)
}

/** Choosing a status, and the question « Hors service » asks first. */
export function useStatusChoice(props: SelectionBarActionsProps) {
	const { t } = useTranslation()
	const [confirming, setConfirming] = useState<string | null>(null)
	const choose = (status: StatusOption) => {
		if (status.code === 'out_of_service' && props.outOfServiceNeedsConfirm) setConfirming(status.id)
		else props.onSetStatus(status.id)
	}
	const dialog = (
		<AlertDialog open={confirming !== null} onOpenChange={(open) => !open && setConfirming(null)}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>
						{t('workspace.equipes.groupActions.outOfServiceTitle', { count: props.count })}
					</AlertDialogTitle>
					<AlertDialogDescription>
						{t('workspace.equipes.groupActions.outOfServiceDescription')}
					</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
					<AlertDialogAction
						className={buttonVariants({ variant: 'destructive' })}
						onClick={() => confirming && props.onSetStatus(confirming)}
					>
						{t('workspace.equipes.groupActions.outOfServiceConfirm')}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
	return { choose, dialog }
}
