import { Link2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { LayerImportStage } from '@/lib/layer-import-api'

import { formatFileSize } from '../../message-attachments'

function hostOf(address: string): string {
	try {
		return new URL(address).host
	} catch {
		return address
	}
}

// Step 2 for a PMTiles of the catalog: copied as is into a Calque lié, so
// there is no count, projection or Périmètre to show, only what is copied.
export function CopiedSummary({
	stage,
	name,
	sourceName,
}: {
	stage: LayerImportStage
	name: string
	sourceName: string
}) {
	const { t, i18n } = useTranslation()
	const prefix = 'workspace.layersPanel.importWizard.summary'
	return (
		<div className="flex flex-col gap-4" data-testid="import-summary">
			<dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
				<dt className="text-muted-foreground">{t(`${prefix}.copiedName`)}</dt>
				<dd className="truncate font-medium">{name}</dd>
				<dt className="text-muted-foreground">{t(`${prefix}.copiedSource`)}</dt>
				<dd className="truncate">{hostOf(sourceName)}</dd>
				<dt className="text-muted-foreground">{t(`${prefix}.copiedSize`)}</dt>
				<dd data-testid="import-copied-size">
					{formatFileSize(stage.sizeBytes ?? 0, i18n.language || 'en')}
				</dd>
			</dl>
			<div
				className="flex gap-3 rounded-lg bg-warning/15 p-3 text-sm"
				data-testid="import-linked-notice"
			>
				<Link2 className="mt-0.5 size-4 shrink-0" />
				<div>
					<p className="font-medium">{t(`${prefix}.linkedTitle`)}</p>
					<p className="text-muted-foreground">{t(`${prefix}.copiedBody`)}</p>
				</div>
			</div>
		</div>
	)
}
