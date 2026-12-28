import type { OperationStatus } from '@faufil/domain'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { useOperationCloseWarnings } from '@/components/operation-close-warnings'
import { OperationStatusChangeDialog } from '@/components/operation-status-change-dialog'
import { useTrialOpening } from '@/components/trial-opening-notice'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardTitle } from '@/components/ui/card'
import { useTRPC } from '@/lib/trpc'
import { cn } from '@/lib/utils'

import type { OperationRow } from './dialogs'
import { OperationDeleteDialog, OperationDeleteZone } from './operation-delete-dialog'
import { OperationDataCard } from './operation-export-dialog'
import { NEXT_STATUS, STEPS, formatDate } from './operation-steps'
import { OperationIdentityCard } from './parametres-identity-card'

interface InformationsSectionProps {
	operation: OperationRow
	canManageOps: boolean
	isOperationAdmin: boolean
	readOnly: boolean
	// The name: an Admin's, like every `operation.update`, on an open Operation.
	editable: boolean
	// Owned by a `TRIAL` Organization, whose closed Operation never reopens.
	trial?: boolean
	// How many Moyens the deletion dialog says go; undefined while loading.
	assetCount?: number
	onOperationDeleted: () => void
}

// « Général » : name, type, progress (its own step button) and deletion.
export function InformationsSection({
	operation,
	canManageOps,
	isOperationAdmin,
	readOnly,
	editable,
	trial = false,
	assetCount,
	onOperationDeleted,
}: InformationsSectionProps) {
	const { t, i18n } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const [isDeleting, setIsDeleting] = useState(false)
	const [pendingStatus, setPendingStatus] = useState<OperationStatus | null>(null)

	const updateOperation = useMutation(
		trpc.operation.update.mutationOptions({
			onSuccess: () =>
				queryClient.invalidateQueries({
					queryKey: trpc.operation.get.queryKey({ id: operation.id }),
				}),
		}),
	)

	// `.mutate`, not the form's `onSubmit` (which swallows failures): toast on success only.
	function confirmStatusChange() {
		if (!pendingStatus) return
		const target = pendingStatus
		updateOperation.mutate(
			{ id: operation.id, status: target },
			{
				onSuccess: () => {
					setPendingStatus(null)
					toast(t(`operations.statusChangedToast.${target}`))
				},
			},
		)
	}

	// An Admin's, like every `operation.update`. Reopening is the banner's (parametres-lock-banner.tsx).
	const canAdvance = isOperationAdmin && !readOnly && operation.status !== 'CLOSED'
	const current = STEPS.indexOf(operation.status)
	const next = NEXT_STATUS[operation.status]
	const trialOpening = useTrialOpening(operation.id, canAdvance && trial && next === 'ACTIVE')
	const closeWarnings = useOperationCloseWarnings(operation.id, pendingStatus === 'CLOSED')

	function stepNote(step: OperationStatus): string {
		const language = i18n.language
		if (step === 'PREPARING') {
			return t('workspace.parametres.steps.createdAt', {
				date: formatDate(operation.createdAt, language),
			})
		}
		if (step === 'ACTIVE') {
			const date = formatDate(operation.activatedAt, language)
			return date
				? t('workspace.parametres.steps.activeSince', { date })
				: t('workspace.parametres.notActivatedYet')
		}
		const date = formatDate(operation.closedAt, language)
		return date
			? t('workspace.parametres.steps.closedAt', { date })
			: t('workspace.parametres.steps.closedHint')
	}

	return (
		<div className="flex max-w-3xl flex-col gap-5">
			<OperationIdentityCard operation={operation} editable={editable} />

			<Card>
				<CardContent className="flex flex-col gap-5">
					<CardTitle>{t('workspace.parametres.progressTitle')}</CardTitle>
					<ol className="flex items-start justify-between gap-3">
						{STEPS.map((step, index) => {
							const [done, isCurrent] = [index < current, index === current]
							return (
								<li
									key={step}
									aria-current={isCurrent ? 'step' : undefined}
									className="flex min-w-0 flex-1 items-start gap-2.5"
								>
									<span
										className={cn(
											'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2',
											done && 'border-primary bg-primary text-primary-foreground',
											isCurrent && 'border-primary',
										)}
									>
										{done && <Check aria-hidden="true" className="size-3" />}
										{isCurrent && <span className="size-2 rounded-full bg-primary" />}
									</span>
									<span className="flex min-w-0 flex-col">
										<span className="text-sm font-medium">{t(`operations.status.${step}`)}</span>
										<span className="text-xs text-muted-foreground">{stepNote(step)}</span>
									</span>
								</li>
							)
						})}
					</ol>
					{canAdvance && (
						<Button className="self-end" variant="outline" onClick={() => setPendingStatus(next)}>
							{t(`workspace.parametres.steps.advance.${operation.status}`)}
						</Button>
					)}
				</CardContent>
			</Card>

			<OperationDataCard operationId={operation.id} canExport={canManageOps} />

			{!readOnly && isOperationAdmin && (
				<OperationDeleteZone canDelete={isOperationAdmin} onDelete={() => setIsDeleting(true)} />
			)}

			<OperationDeleteDialog
				open={isDeleting}
				onOpenChange={setIsDeleting}
				operation={operation}
				assetCount={assetCount}
				onDeleted={() => {
					setIsDeleting(false)
					onOperationDeleted()
				}}
			/>

			<OperationStatusChangeDialog
				open={pendingStatus !== null}
				onOpenChange={(open) => !open && setPendingStatus(null)}
				transition={{ from: operation.status, to: pendingStatus ?? operation.status }}
				isPending={updateOperation.isPending}
				onConfirm={confirmStatusChange}
				trialOpening={trialOpening}
				closeWarnings={closeWarnings}
			/>
		</div>
	)
}
