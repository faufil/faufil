import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SortableEntityGrid } from '@/components/sortable-entity-grid'
import {
	CreateZoneTypeTemplateDialog,
	DeleteZoneTypeTemplateDialog,
	EditZoneTypeTemplateDialog,
	type ZoneTypeTemplateRow,
} from '@/components/type-dialogs'
import { useTRPC } from '@/lib/trpc'
import { useCompactLayout } from '@/lib/use-compact-layout'
import { cn } from '@/lib/utils'
import { ZoneRouteEffectCell } from '@/pages/operation-workspace/parametres-zone-types-section'

import { TemplateRow, useReorderTemplates } from './template-row'
import type { PageProps } from './templates-panel'
import { TypesPageHead } from './types-page-head'

// The Zone Type Templates page of the Modèles, with what each does to routes,
// as in the Operation.
export function ZoneTypeTemplates({ organizationId, canManage }: PageProps) {
	const { t } = useTranslation()
	const compact = useCompactLayout() // No column headers: the column goes under the name
	const trpc = useTRPC()
	const onReorder = useReorderTemplates('zoneTypeTemplate', organizationId)
	const { data } = useQuery(trpc.zoneTypeTemplate.list.queryOptions({ organizationId }))
	const [editing, setEditing] = useState<ZoneTypeTemplateRow | null>(null)
	const [deleting, setDeleting] = useState<ZoneTypeTemplateRow | null>(null)

	return (
		<div className="flex flex-col gap-4">
			<TypesPageHead
				organizationId={organizationId}
				title={t('organizationWorkspace.nav.zoneTypes')}
				subtitle={t('organizationWorkspace.modelsPage.zoneTypesSubtitle')}
				catalog="zone"
				canManage={canManage}
				action={<CreateZoneTypeTemplateDialog organizationId={organizationId} disabled={false} />}
			/>
			<SortableEntityGrid
				layout="list"
				header={
					compact ? undefined : (
						<div
							className={cn(
								'flex items-center gap-3 bg-muted/50 py-2.5 pr-3 text-xs font-medium text-muted-foreground',
								canManage ? 'pl-20' : 'pl-12',
							)}
						>
							<span className="flex-1">{t('workspace.parametres.types.name')}</span>
							<span className="w-48 shrink-0">{t('workspace.parametres.types.routes')}</span>
							<span className="w-8" />
						</div>
					)
				}
				items={data}
				emptyText={t('zoneTypes.empty')}
				sortable={canManage}
				onReorder={onReorder}
				renderItem={(zoneType) => (
					<TemplateRow
						item={zoneType}
						marker={
							<span
								className="h-6 w-9 shrink-0 rounded-sm"
								style={{
									backgroundColor: zoneType.fillColor ?? 'transparent',
									border: `2px ${zoneType.strokeStyle} ${zoneType.strokeColor}`,
								}}
							/>
						}
						name={zoneType.name}
						canManage={canManage}
						onEdit={setEditing}
						onDelete={setDeleting}
					>
						<ZoneRouteEffectCell kind={zoneType.defaultKind} className="w-48" />
					</TemplateRow>
				)}
			/>
			<EditZoneTypeTemplateDialog
				zoneTypeTemplate={editing}
				organizationId={organizationId}
				onOpenChange={(open) => !open && setEditing(null)}
			/>
			<DeleteZoneTypeTemplateDialog
				zoneTypeTemplate={deleting}
				organizationId={organizationId}
				onOpenChange={(open) => !open && setDeleting(null)}
			/>
		</div>
	)
}
