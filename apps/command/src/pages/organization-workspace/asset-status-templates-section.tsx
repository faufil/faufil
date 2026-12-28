import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
	type AssetStatusTemplateRow,
	EditAssetStatusTemplateDialog,
} from '@/components/asset-status-template-dialog'
import { useTRPC } from '@/lib/trpc'

import { AssetStatusTemplateRowView } from './asset-status-template-row'
import { ModelsPageHead } from './models-page-head'

// (org-04) — the five fixed Asset Statuses as a list: relabel
// and recolour only, no create, no delete.
export function AssetStatusTemplatesSection({
	organizationId,
	canManage,
}: {
	organizationId: string
	canManage: boolean
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { data: assetStatusTemplates } = useQuery(
		trpc.assetStatusTemplate.list.queryOptions({ organizationId }),
	)
	const [editingStatus, setEditingStatus] = useState<AssetStatusTemplateRow | null>(null)

	return (
		<div className="flex flex-col gap-4">
			<ModelsPageHead
				organizationId={organizationId}
				title={t('organizationWorkspace.nav.assetStatuses')}
				subtitle={t('organizationWorkspace.modelsPage.assetStatusesSubtitle')}
			/>
			{assetStatusTemplates?.length === 0 && (
				<p className="text-muted-foreground">{t('assetStatuses.empty')}</p>
			)}
			{!!assetStatusTemplates?.length && (
				<ul className="flex flex-col divide-y overflow-hidden rounded-lg border bg-card">
					{assetStatusTemplates.map((status) => (
						<AssetStatusTemplateRowView
							key={status.id}
							status={status}
							canManage={canManage}
							onEdit={() => setEditingStatus(status)}
						/>
					))}
				</ul>
			)}

			<EditAssetStatusTemplateDialog
				assetStatusTemplate={editingStatus}
				organizationId={organizationId}
				onOpenChange={(open) => !open && setEditingStatus(null)}
			/>
		</div>
	)
}
