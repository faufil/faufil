import { CircleAlert, Layers } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import type { LayerImportApiError } from '@/lib/layer-import-api'

import { formatFileSize } from '../../message-attachments'
import type { ImportErrorActions } from './import-errors'

// Maquette 04-limite, « import refusé »: the trial has no room for this layer. What it
// would take, what is left, and the two ways out.
export function StorageLimitError({
	error,
	fileName,
	address,
	actions,
}: {
	error: LayerImportApiError
	fileName: string | null
	address: string | null
	actions: ImportErrorActions
}) {
	const { t, i18n } = useTranslation()
	const prefix = 'workspace.layersPanel.importWizard.errors'
	const size = (bytes: number) => formatFileSize(bytes, i18n.language)
	const requested = size(error.storage?.requestedBytes ?? 0)
	return (
		<div className="flex flex-col gap-4" data-testid="import-error" role="alert">
			<div className="flex items-center gap-3">
				<span className="flex size-9 items-center justify-center rounded-md bg-muted">
					<Layers className="size-4" aria-hidden />
				</span>
				<span className="flex flex-col">
					<span className="text-sm font-medium">{fileName ?? address}</span>
					<span className="text-xs text-muted-foreground">{requested}</span>
				</span>
			</div>
			<p className="flex items-center gap-2 rounded-md bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
				<CircleAlert className="size-4 shrink-0" aria-hidden />
				{t(`${prefix}.storage-limit.body`, {
					requested,
					remaining: size(error.storage?.remainingBytes ?? 0),
				})}
			</p>
			<div className="flex flex-wrap justify-end gap-2">
				<Button type="button" variant="outline" onClick={actions.onClose}>
					{t('common.cancel')}
				</Button>
				<Button type="button" onClick={fileName ? actions.onPickFile : actions.onEditAddress}>
					{t(fileName ? `${prefix}.buttons.otherFile` : `${prefix}.buttons.editAddress`)}
				</Button>
			</div>
		</div>
	)
}
