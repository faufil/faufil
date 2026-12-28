import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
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
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { isConfirmationArmed } from '@/lib/account-deletion'
import { useTRPC } from '@/lib/trpc'
import { Trash2 } from 'lucide-react'

const key = 'instanceAdmin.dataPurge'

// Manual, instance-wide purge of position history: an operator's blunt
// reset button, not the automatic retention pipeline. "Données"
// tab of the instance-admin panel, reached only by an Instance Manager (the
// layout's own guard, `instance-admin-layout.tsx`) — every procedure here is
// also independently gated server-side by `requireInstanceManager`.
//
// Confirmation is a typed exact phrase, not a plain click-to-confirm
// (`ConfirmDeleteDialog`): this is irreversible and instance-wide, not a single
// entity. Same `isConfirmationArmed` idiom as App PC's own account deletion
// — deliberateness, not transcription accuracy, is the point.
export function DataPurgePage() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	const [open, setOpen] = useState(false)
	const [confirmation, setConfirmation] = useState('')
	const [error, setError] = useState<string | null>(null)
	const [result, setResult] = useState<{
		positions: number
		assetPositionHistory: number
		assetPositions: number
	} | null>(null)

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
			onError: () => {
				setError(t(`${key}.error`))
			},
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
		<section
			className="flex max-w-3xl flex-col gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-5"
			data-testid="data-purge-zone"
		>
			<h2 className="flex items-center gap-2 text-lg font-semibold text-destructive">
				<Trash2 aria-hidden className="size-5" />
				{t(`${key}.title`)}
			</h2>
			<p className="text-sm">{t(`${key}.intro`)}</p>

			{/* What is erased, with its count, then what stays: read before the button. */}
			<div className="flex flex-col gap-1 rounded-lg bg-background/70 p-4 text-sm">
				<h3 className="font-medium">{t(`${key}.erasedTitle`)}</h3>
				<dl className="divide-y">
					{rows.map(([id, count]) => (
						<div key={id} className="flex justify-between gap-3 py-2">
							<dt>{t(`${key}.erased.${id}`)}</dt>
							<dd className="font-semibold tabular-nums" data-testid="data-purge-count">
								{countsQuery.isLoading ? '…' : (count ?? 0).toLocaleString()}
							</dd>
						</div>
					))}
				</dl>
				<h3 className="mt-2 font-medium">{t(`${key}.keptTitle`)}</h3>
				<p className="text-muted-foreground">{t(`${key}.kept`)}</p>
			</div>

			{result ? (
				<output className="block text-sm">{t(`${key}.resultSummary`, result)}</output>
			) : null}

			{/* Controlled rather than trigger-driven, as in delete-account-section.tsx: the shared
			    alert-dialog primitive exports no Trigger. */}
			<Button variant="destructive" className="self-start" onClick={() => handleOpenChange(true)}>
				{t(`${key}.purgeButton`)}
			</Button>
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
		</section>
	)
}
