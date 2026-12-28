import { Download, type LucideIcon } from 'lucide-react'
import { type ReactNode, useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { MutationErrorText } from '@/components/mutation-error-text'
import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { guardOpenChangeWhilePending } from '@/lib/dialog-pending-guard'

export interface DeletionLoss {
	icon: LucideIcon
	label: string
}

// The red of « Supprimer définitivement » and of the « Supprimer… » band that opens it.
export const SOLID_DESTRUCTIVE =
	'bg-destructive text-white dark:text-warm-900 hover:bg-destructive/85'

// Spaces around either name do not count: « Alpha » matches « Alpha  ».
export function deletionNameMatches(typed: string, name: string): boolean {
	return typed.trim() === name.trim()
}

// Deleting an Operation or an Organization (docs/design-refs/2280-parametrage, 07):
// the dialog lists what goes, can show the export first, and asks to type the name back.
// `renderExport` draws the export in place of the list; its `back` returns to the deletion
// with the name already typed kept.
export function DeleteWithLossesDialog({
	open,
	onOpenChange,
	name,
	losses,
	note,
	typeNameLabel,
	renderExport,
	isPending,
	error,
	onConfirm,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	name: string
	losses: DeletionLoss[]
	note?: string
	typeNameLabel: string
	renderExport?: (back: () => void) => ReactNode
	isPending: boolean
	error?: unknown
	onConfirm: () => void
}) {
	const { t } = useTranslation()
	const inputId = useId()
	const [typed, setTyped] = useState('')
	const [exporting, setExporting] = useState(false)
	useEffect(() => {
		if (!open) {
			setTyped('')
			setExporting(false)
		}
	}, [open])

	const matches = deletionNameMatches(typed, name)

	return (
		<Dialog open={open} onOpenChange={guardOpenChangeWhilePending(isPending, onOpenChange)}>
			<DialogContent className="gap-0 p-0 sm:max-w-[540px]">
				{exporting && renderExport ? (
					<div className="p-4">{renderExport(() => setExporting(false))}</div>
				) : (
					<form
						onSubmit={(event) => {
							event.preventDefault()
							if (matches && !isPending) onConfirm()
						}}
					>
						<div className="flex flex-col gap-4 px-6 pt-6 pb-5">
							<DialogHeader>
								<DialogTitle className="pr-6 text-xl">
									{t('common.deleteDialog.title', { name })}
								</DialogTitle>
							</DialogHeader>
							<div className="flex flex-col gap-2.5">
								<DialogDescription className="text-sm text-foreground">
									{t('common.deleteDialog.lossesIntro')}
								</DialogDescription>
								<ul className="flex flex-col gap-1.5 text-sm">
									{losses.map(({ icon: Icon, label }) => (
										<li key={label} className="flex items-center gap-2.5">
											<Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
											{label}
										</li>
									))}
								</ul>
								{note && <p className="text-sm text-muted-foreground">{note}</p>}
							</div>
							{renderExport && (
								<Button
									type="button"
									variant="outline"
									className="self-start"
									onClick={() => setExporting(true)}
								>
									<Download aria-hidden="true" />
									{t('common.deleteDialog.exportFirst')}
								</Button>
							)}
							<div className="flex flex-col gap-1.5">
								<label htmlFor={inputId} className="text-sm font-medium">
									{typeNameLabel}
								</label>
								<Input
									id={inputId}
									value={typed}
									placeholder={name}
									autoComplete="off"
									onChange={(event) => setTyped(event.target.value)}
								/>
							</div>
							<MutationErrorText error={error} />
						</div>
						<DialogFooter className="m-0 bg-transparent px-6 py-3.5">
							<Button
								type="button"
								variant="outline"
								disabled={isPending}
								onClick={() => onOpenChange(false)}
							>
								{t('common.cancel')}
							</Button>
							<Button type="submit" className={SOLID_DESTRUCTIVE} disabled={!matches || isPending}>
								{isPending ? t('common.deleting') : t('common.deleteDialog.confirm')}
							</Button>
						</DialogFooter>
					</form>
				)}
			</DialogContent>
		</Dialog>
	)
}
