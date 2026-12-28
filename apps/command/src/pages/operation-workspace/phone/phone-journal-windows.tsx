import { FileSpreadsheet, FileText, FileType, Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'

import { JournalFilterFields } from '../journal-filter-fields'
import { EXPORT_FORMATS, type JournalExportInput, useJournalExport } from '../use-journal-export'
import type { JournalFeed } from '../use-journal-feed'

// The Journal's filter and export open in a window, which takes the whole
// screen on a phone (dialog-layout.ts).

type WindowProps = { open: boolean; onOpenChange: (open: boolean) => void }

// Bigger rows than the desktop popover: the same fields, touched with a finger.
const TOUCH_FIELDS =
	'flex flex-col gap-5 text-base [&_input[type=checkbox]]:size-5 [&_input]:h-11 [&_input]:text-base [&_label]:min-h-10 [&_label]:text-base'

export function PhoneJournalFilterWindow({
	open,
	onOpenChange,
	filter,
}: WindowProps & { filter: JournalFeed['filter'] }) {
	const { t } = useTranslation()
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{t('workspace.journal.phone.filterTitle')}</DialogTitle>
				</DialogHeader>
				<div className={TOUCH_FIELDS}>
					<JournalFilterFields state={filter.state} onChange={filter.setState} />
				</div>
				<DialogFooter>
					<Button variant="ghost" size="lg" disabled={!filter.isActive} onClick={filter.reset}>
						{t('workspace.journal.filter.reset')}
					</Button>
					<Button size="lg" onClick={() => onOpenChange(false)}>
						{t('workspace.journal.phone.showEntries')}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}

const FORMAT_ICON = { csv: FileText, xlsx: FileSpreadsheet, pdf: FileType } as const

export function PhoneJournalExportWindow({
	open,
	onOpenChange,
	input,
}: WindowProps & { input: JournalExportInput }) {
	const { t } = useTranslation()
	const { handleExport, pendingFormat } = useJournalExport(input)
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{t('workspace.journal.phone.exportTitle')}</DialogTitle>
				</DialogHeader>
				<div className="flex flex-col gap-2">
					{EXPORT_FORMATS.map((format) => {
						const Icon = pendingFormat === format ? Loader2 : FORMAT_ICON[format]
						return (
							<Button
								key={format}
								variant="outline"
								className="h-14 justify-start gap-3 text-base"
								disabled={pendingFormat !== null}
								onClick={async () => {
									await handleExport(format)
									onOpenChange(false)
								}}
							>
								<Icon className={pendingFormat === format ? 'animate-spin' : undefined} />
								{t(`workspace.journal.export.${format}`)}
							</Button>
						)
					})}
				</div>
			</DialogContent>
		</Dialog>
	)
}
