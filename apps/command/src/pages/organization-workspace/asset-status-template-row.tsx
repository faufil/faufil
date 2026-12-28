import { Pencil } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { AssetStatusTemplateRow } from '@/components/asset-status-template-dialog'
import { Button } from '@/components/ui/button'
import { resolveAssetStatusLabel } from '@/lib/asset-status-label'
import { statusChip } from '@/lib/status-badge-style'

// (org-04) — one of the five fixed Asset Statuses: its colour, its name in a
// pill of that colour, what sets it, and the pencil for who may manage.
export function AssetStatusTemplateRowView({
	status,
	canManage,
	onEdit,
}: {
	status: AssetStatusTemplateRow
	canManage: boolean
	onEdit: () => void
}) {
	const { t } = useTranslation()
	// Resolved per render (not at the list boundary) so the editor keeps the raw null,
	// "not customized", while the row still shows the translated default.
	const label = resolveAssetStatusLabel(t, status)
	return (
		<li className="flex items-center gap-4 px-4 py-3">
			<span className="size-4 shrink-0 rounded-full" style={{ backgroundColor: status.color }} />
			<span className="w-40 shrink-0">
				<span {...statusChip(status.color, 'rounded-md px-2 py-0.5 text-sm font-medium')}>
					{label}
				</span>
			</span>
			<span className="flex-1 text-sm text-muted-foreground">
				{status.code && t(`organizationWorkspace.modelsPage.statusHints.${status.code}`)}
			</span>
			{canManage && (
				<Button
					variant="ghost"
					size="icon-sm"
					aria-label={`${t('common.edit')} ${label}`}
					onClick={onEdit}
				>
					<Pencil />
				</Button>
			)}
		</li>
	)
}
