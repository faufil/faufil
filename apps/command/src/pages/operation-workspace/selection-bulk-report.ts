import type { TFunction } from 'i18next'
import { toast } from 'sonner'

import type { BulkAction, BulkReport, BulkSkipReason } from './selection-bulk'

const REASONS: BulkSkipReason[] = ['noDestination', 'notWritable', 'forbidden', 'error']

// « Destination annulée pour 2 moyens. Binôme A2 et Étienne n'en avaient pas : rien
// n'a changé pour eux. » One sentence per reason, names in the language's own list form.
// A message is not a change: its sentences say « non envoyé » (`skippedMessage`).
export function bulkReportText(
	t: TFunction,
	language: string,
	action: BulkAction,
	report: BulkReport,
	nameOf: (assetId: string) => string,
): { title: string; description: string | undefined } {
	const list = new Intl.ListFormat(language, { type: 'conjunction' })
	const skipped = action === 'message' ? 'skippedMessage' : 'skipped'
	const sentences = REASONS.flatMap((reason) => {
		const names = report.skipped.filter((s) => s.reason === reason).map((s) => nameOf(s.assetId))
		if (names.length === 0) return []
		return [
			t(`workspace.equipes.groupActions.${skipped}.${reason}`, {
				count: names.length,
				names: list.format(names),
			}),
		]
	})
	return {
		title: t(`workspace.equipes.groupActions.done.${action}`, { count: report.changed.length }),
		description: sentences.length > 0 ? sentences.join(' ') : undefined,
	}
}

// The dark report of the mockup (16-actions-groupees.png), top right.
export function toastBulkReport(...args: Parameters<typeof bulkReportText>) {
	const { title, description } = bulkReportText(...args)
	toast(title, {
		description,
		position: 'top-right',
		classNames: {
			toast: 'bg-foreground! text-background! border-0!',
			description: 'text-background/80!',
		},
	})
}
