import type { OperationStatus, OperationType } from '@faufil/domain'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Badge } from '@/components/ui/badge'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { HelpHint } from '@/components/ui/help-hint'
import { useTRPC } from '@/lib/trpc'

import { useOperationCloseWarnings } from './operation-close-warnings'
import { OPERATION_STATUS_CLASSES } from './operation-meta'
import { OperationStatusChangeDialog } from './operation-status-change-dialog'
import { useTrialOpening } from './trial-opening-notice'

interface OperationStatusMenuProps {
	operationId: string
	status: OperationStatus
	type: OperationType
	canChange: boolean
}

// Activating (and closing) an Operation from the header, via the status pill an
// Admin already reads, instead of Paramètres > Informations (which keeps its own select).
// CLOSED has no quick action here: reopening stays in Paramètres.
export function OperationStatusMenu({
	operationId,
	status,
	type,
	canChange,
}: OperationStatusMenuProps) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const [pendingStatus, setPendingStatus] = useState<OperationStatus | null>(null)
	const trialOpening = useTrialOpening(operationId, canChange && status === 'PREPARING')
	const closeWarnings = useOperationCloseWarnings(operationId, pendingStatus === 'CLOSED')

	const updateStatus = useMutation(
		trpc.operation.update.mutationOptions({
			onSuccess: (_, variables) => {
				queryClient.invalidateQueries({
					queryKey: trpc.operation.get.queryKey({ id: operationId }),
				})
				if (variables.status) toast(t(`operations.statusChangedToast.${variables.status}`))
			},
		}),
	)

	const nextAction =
		status === 'PREPARING'
			? ({ target: 'ACTIVE', label: t('operations.activateFromHeader') } as const)
			: status === 'ACTIVE'
				? ({ target: 'CLOSED', label: t('operations.closeFromHeader') } as const)
				: null

	// The menu's name starts with what the pill shows.
	const pillText = [
		t(`operations.status.${status}`),
		type === 'TRAINING' ? t('operations.typeTraining') : null,
	]
		.filter(Boolean)
		.join(' ')
	const pill = (
		<div className="flex items-center gap-1.5">
			<Badge className={OPERATION_STATUS_CLASSES[status]}>{t(`operations.status.${status}`)}</Badge>
			{/* REAL is the default/unmarked case — only TRAINING gets a badge, so a
			live Operation never looks like it might be a drill (see OperationMeta). */}
			{type === 'TRAINING' && <Badge variant="warning">{t('operations.typeTraining')}</Badge>}
		</div>
	)

	if (!canChange || !nextAction) return pill

	return (
		<>
			<div className="flex items-center gap-1">
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<button
							type="button"
							aria-label={t('operations.statusMenuLabel', { status: pillText })}
							className="cursor-pointer rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
						>
							{pill}
						</button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end">
						<DropdownMenuItem
							onSelect={() => setPendingStatus(nextAction.target)}
							className="whitespace-nowrap"
						>
							{nextAction.label}
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
				{/* Sibling of the trigger button, not inside it: the
				pill itself is the DropdownMenuTrigger, and nesting HelpHint's own
				button there would be invalid HTML (button-inside-button). */}
				<HelpHint i18nKey="operations.statusMenuHelp" />
			</div>
			<OperationStatusChangeDialog
				open={pendingStatus !== null}
				onOpenChange={(open) => !open && setPendingStatus(null)}
				transition={{ from: status, to: pendingStatus ?? nextAction.target }}
				isPending={updateStatus.isPending}
				trialOpening={trialOpening}
				closeWarnings={closeWarnings}
				onConfirm={() => {
					if (!pendingStatus) return
					updateStatus.mutate(
						{ id: operationId, status: pendingStatus },
						{ onSuccess: () => setPendingStatus(null) },
					)
				}}
			/>
		</>
	)
}
