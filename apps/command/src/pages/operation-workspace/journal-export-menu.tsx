// The Journal panel's "Exporter" affordance. Gated Admin/Éditeur the same
// way as the composer (`canManage` in journal-panel.tsx), hidden rather than disabled.
// The export itself is `useJournalExport`.
import { Download, FileSpreadsheet, FileText, FileType } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

import { type JournalExportInput, useJournalExport } from './use-journal-export'

export function JournalExportMenu(props: JournalExportInput) {
	const { t } = useTranslation()
	const { handleExport, pendingFormat } = useJournalExport(props)

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					variant="outline"
					size="sm"
					className="px-2"
					disabled={pendingFormat !== null}
					aria-label={t('workspace.journal.export.button')}
				>
					<Download className="size-3.5" />
					{t('workspace.journal.export.button')}
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start">
				<DropdownMenuItem onSelect={() => handleExport('csv')}>
					<FileText className="size-3.5" />
					{t('workspace.journal.export.csv')}
				</DropdownMenuItem>
				<DropdownMenuItem onSelect={() => handleExport('xlsx')}>
					<FileSpreadsheet className="size-3.5" />
					{t('workspace.journal.export.xlsx')}
				</DropdownMenuItem>
				<DropdownMenuItem onSelect={() => handleExport('pdf')}>
					<FileType className="size-3.5" />
					{t('workspace.journal.export.pdf')}
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	)
}
