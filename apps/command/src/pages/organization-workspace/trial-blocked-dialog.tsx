import { useMutation } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { ConfirmDeleteDialog } from '@/components/confirm-delete-dialog'
import { MutationErrorText } from '@/components/mutation-error-text'
import type { OperationSummary } from '@/components/operation-card'
import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'
import { useTRPC } from '@/lib/trpc'

import { useRefreshOperationList } from './operation-access'

// The trial Organization's Operation that is not closed yet, and what the caller
// may do with it. Absent: the create trigger opens the form as for any other Organization.
export type TrialBlocker = {
	operation: OperationSummary
	isOperationAdmin: boolean
	canOpen: boolean
}

// The Operation of a trial Organization that is not closed yet, so blocks a new one.
export function blockingTrialOperation(operations: readonly OperationSummary[] | undefined) {
	const notClosed = operations?.filter((operation) => operation.status !== 'CLOSED') ?? []
	return notClosed.find((operation) => operation.status === 'ACTIVE') ?? notClosed[0] ?? null
}

const DAY_MS = 24 * 60 * 60 * 1000

// « demain, 14:33 » : today and tomorrow by name, a later day by its date.
export function formatTrialEnd(end: Date, language: string, now = new Date()): string {
	const time = new Intl.DateTimeFormat(language, { timeStyle: 'short' }).format(end)
	const midnight = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate())
	const days = Math.round((midnight(end).getTime() - midnight(now).getTime()) / DAY_MS)
	const day =
		days === 0 || days === 1
			? new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(days, 'day')
			: new Intl.DateTimeFormat(language, { day: 'numeric', month: 'long' }).format(end)
	return `${day}, ${time}`
}

const strong = { strong: <strong className="font-semibold text-foreground" /> }

// design-refs/1962-essai-24h/renders/08-bloque.png. A trial
// Organization has one Operation at a time: the create buttons open this instead of the
// form while one is open or in preparation. Its Admin can close or delete it from here,
// then the form opens (`onCleared`).
export function TrialBlockedDialog({
	operation,
	isOperationAdmin,
	canOpen,
	organizationId,
	open,
	onOpenChange,
	onCleared,
}: TrialBlocker & {
	organizationId: string
	open: boolean
	onOpenChange: (open: boolean) => void
	onCleared: () => void
}) {
	const { t, i18n } = useTranslation()
	const trpc = useTRPC()
	const refreshOperationList = useRefreshOperationList(organizationId)
	const [confirmingDelete, setConfirmingDelete] = useState(false)

	const cleared = async () => {
		await refreshOperationList()
		onOpenChange(false)
		onCleared()
	}
	const closeOperation = useMutation(
		trpc.operation.update.mutationOptions({
			onSuccess: async () => {
				toast(t('operations.statusChangedToast.CLOSED'))
				await cleared()
			},
		}),
	)
	const deleteOperation = useMutation(
		trpc.operation.delete.mutationOptions({
			onSuccess: async () => {
				setConfirmingDelete(false)
				await cleared()
			},
		}),
	)

	const active = operation.status === 'ACTIVE'
	const key = `organizationWorkspace.operationsPage.trialBlocked.${active ? 'ACTIVE' : 'PREPARING'}`
	const end =
		active && operation.plannedEndAt
			? formatTrialEnd(new Date(operation.plannedEndAt), i18n.language)
			: null
	const text = (part: string) => (
		<Trans i18nKey={`${key}.${part}`} values={{ name: operation.name, end }} components={strong} />
	)
	const state = text(active && !end ? 'stateNoEnd' : 'state')

	return (
		<>
			<Dialog open={open} onOpenChange={onOpenChange}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>{t(`${key}.title`)}</DialogTitle>
						<DialogDescription>
							{t('organizationWorkspace.operationsPage.trialBlocked.oneAtATime')}{' '}
							{isOperationAdmin ? (
								<>
									{active && <>{state} </>}
									{text('next')}
								</>
							) : (
								<>
									{state} {t(`${key}.askAdmin`)}
								</>
							)}
						</DialogDescription>
					</DialogHeader>
					<MutationErrorText error={closeOperation.error} />
					<DialogFooter>
						{active ? (
							<>
								<Button variant="outline" onClick={() => onOpenChange(false)}>
									{t('common.cancel')}
								</Button>
								{isOperationAdmin && (
									<Button
										disabled={closeOperation.isPending}
										onClick={() => closeOperation.mutate({ id: operation.id, status: 'CLOSED' })}
									>
										{t(`${key}.action`)}
									</Button>
								)}
							</>
						) : (
							<>
								{isOperationAdmin && (
									<Button variant="outline" onClick={() => setConfirmingDelete(true)}>
										{t(`${key}.delete`)}
									</Button>
								)}
								{canOpen ? (
									<Button asChild>
										<Link to="/operations/$operationId" params={{ operationId: operation.id }}>
											{t(`${key}.action`)}
										</Link>
									</Button>
								) : (
									<Button variant="outline" onClick={() => onOpenChange(false)}>
										{t('common.cancel')}
									</Button>
								)}
							</>
						)}
					</DialogFooter>
				</DialogContent>
			</Dialog>
			<ConfirmDeleteDialog
				open={confirmingDelete}
				onOpenChange={setConfirmingDelete}
				name={operation.name}
				isPending={deleteOperation.isPending}
				error={deleteOperation.error}
				onConfirm={() => deleteOperation.mutate({ id: operation.id })}
			/>
		</>
	)
}
