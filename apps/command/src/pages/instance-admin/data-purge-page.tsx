import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SOLID_DESTRUCTIVE } from '@/components/delete-with-losses-dialog'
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
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { isConfirmationArmed } from '@/lib/account-deletion'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'
import { Trash2 } from 'lucide-react'

import { AdminPageHeader } from './admin-page-header'

const key = 'instanceAdmin.dataPurge'
type PurgeResult = RouterOutputs['instanceAdmin']['purgeAllPositionHistory']

// Manual, instance-wide purge of position history: an operator's blunt reset button, not the
// automatic retention pipeline. Reached only by an Instance Manager (the layout's guard), and
// every procedure here is also gated server-side by `requireInstanceManager`.
//
// Confirmation is a typed exact phrase, not a plain click (`ConfirmDeleteDialog`): this is
// irreversible and instance-wide. Same `isConfirmationArmed` idiom as the account deletion:
// deliberateness, not transcription accuracy, is the point.
export function DataPurgePage() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	const [open, setOpen] = useState(false)
	const [confirmation, setConfirmation] = useState('')
	const [error, setError] = useState<string | null>(null)
	const [result, setResult] = useState<PurgeResult | null>(null)

	const countsQuery = useQuery(trpc.instanceAdmin.countPositionHistory.queryOptions())

	const expectedWord = t(`${key}.confirmWord`)
	const armed = isConfirmationArmed(confirmation, expectedWord)

	const purge = useMutation(
		trpc.instanceAdmin.purgeAllPositionHistory.mutationOptions({
			onSuccess: async (data) => {
				setResult(data)
				handleOpenChange(false)
				await queryClient.invalidateQueries({
					queryKey: trpc.instanceAdmin.countPositionHistory.queryKey(),
				})
			},
			onError: () => setError(t(`${key}.error`)),
		}),
	)

	function handleOpenChange(next: boolean) {
		setOpen(next)
		if (next) return
		// Never reopen onto an already-armed button.
		setConfirmation('')
		setError(null)
	}

	const counts = countsQuery.data
	const rows = [
		['positions', counts?.positions],
		['assetPositionHistory', counts?.assetPositionHistory],
		['assetPositions', counts?.assetPositions],
	] as const
	const total = rows.reduce((sum, [, count]) => sum + (count ?? 0), 0)

	return (
		<>
			<AdminPageHeader title={t('instanceAdmin.nav.data')} />
			<Card className="max-w-4xl" data-testid="data-purge-zone">
				<CardContent className="flex flex-col gap-4 px-6">
					<h2 className="text-lg font-semibold">{t(`${key}.title`)}</h2>
					<p className="text-sm">{t(`${key}.intro`)}</p>

					{/* What is erased, with its count, then what stays: read before the button. */}
					<div className="grid gap-6 text-sm md:grid-cols-2">
						<div>
							<h3 className="border-b pb-2 font-semibold">{t(`${key}.erasedTitle`)}</h3>
							<dl className="divide-y">
								{rows.map(([id, count]) => (
									<div key={id} className="flex justify-between gap-3 py-2.5">
										<dt className="text-muted-foreground">{t(`${key}.erased.${id}`)}</dt>
										<dd className="tabular-nums" data-testid="data-purge-count">
											{countsQuery.isLoading ? '…' : (count ?? 0).toLocaleString()}
										</dd>
									</div>
								))}
							</dl>
						</div>
						<div>
							<h3 className="pb-2 font-semibold">{t(`${key}.keptTitle`)}</h3>
							<p className="text-muted-foreground">{t(`${key}.kept`)}</p>
						</div>
					</div>

					{result ? (
						<output className="block text-sm">{t(`${key}.resultSummary`, result)}</output>
					) : null}

					{/* Controlled rather than trigger-driven, as in delete-account-section.tsx: the shared
			    alert-dialog primitive exports no Trigger. */}
					<div className="border-t pt-4">
						<Button className={SOLID_DESTRUCTIVE} onClick={() => handleOpenChange(true)}>
							<Trash2 aria-hidden />
							{t(`${key}.purgeButton`)}
						</Button>
					</div>
					<AlertDialog open={open} onOpenChange={handleOpenChange}>
						<AlertDialogContent>
							<AlertDialogHeader>
								<AlertDialogTitle>{t(`${key}.confirmTitle`)}</AlertDialogTitle>
								<AlertDialogDescription>
									{t(`${key}.confirmDescription`, { count: total })}
								</AlertDialogDescription>
							</AlertDialogHeader>

							<div className="flex flex-col gap-2">
								<label className="text-sm font-medium" htmlFor="data-purge-confirm">
									{t(`${key}.confirmHint`, { word: expectedWord })}
								</label>
								<Input
									id="data-purge-confirm"
									value={confirmation}
									onChange={(event) => setConfirmation(event.target.value)}
									placeholder={expectedWord}
									autoComplete="off"
								/>
								{error ? <p className="text-sm text-destructive">{error}</p> : null}
							</div>

							<AlertDialogFooter>
								<AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
								<AlertDialogAction
									className={buttonVariants({ variant: 'destructive' })}
									disabled={!armed || purge.isPending}
									// Guarded here as well as by `disabled`: `onSelect` on a Radix action
									// fires before disabled styling would stop a keyboard activation.
									onClick={(event) => {
										// Keep the dialog open on click — closing it would unmount the
										// error message the operator needs to read; success closes it
										// explicitly via `handleOpenChange` in `onSuccess` above.
										event.preventDefault()
										if (!armed || purge.isPending) return
										setError(null)
										purge.mutate()
									}}
								>
									{t(`${key}.confirmSubmit`)}
								</AlertDialogAction>
							</AlertDialogFooter>
						</AlertDialogContent>
					</AlertDialog>
				</CardContent>
			</Card>
		</>
	)
}
