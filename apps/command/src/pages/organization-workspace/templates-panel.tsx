import { useQuery } from '@tanstack/react-query'
import { Info, Route } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ICON_COMPONENTS } from '@/components/icon-picker'
import { SortableEntityGrid } from '@/components/sortable-entity-grid'
import {
	type AssetTypeTemplateRow,
	CreateAssetTypeTemplateDialog,
	CreatePoiTypeTemplateDialog,
	DeleteAssetTypeTemplateDialog,
	DeletePoiTypeTemplateDialog,
	EditAssetTypeTemplateDialog,
	EditPoiTypeTemplateDialog,
	type PoiTypeTemplateRow,
} from '@/components/type-dialogs'
import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTRPC } from '@/lib/trpc'
import { useCompactLayout } from '@/lib/use-compact-layout'
import { cn } from '@/lib/utils'
import { PoiMarkerBadge } from '@/pages/operation-workspace/poi-marker-badge'

import { AssetStatusTemplatesSection } from './asset-status-templates-section'
import { TemplateRow, useReorderTemplates } from './template-row'
import { TypesPageHead } from './types-page-head'
import { ZoneTypeTemplates } from './zone-type-templates'

// Asset/POI/Zone Type Template catalogs — the Modèles pages of
// the Organization workspace, one catalog per page, as lists (org-03).
export type TemplatesSection = 'asset-statuses' | 'asset-types' | 'poi-types' | 'zone-types'

export function TemplatesPanel(props: {
	organizationId: string
	canManage: boolean
	section: TemplatesSection
}) {
	if (props.section === 'asset-statuses') return <AssetStatusTemplatesSection {...props} />
	if (props.section === 'asset-types') return <AssetTypeTemplates {...props} />
	if (props.section === 'poi-types') return <PoiTypeTemplates {...props} />
	return <ZoneTypeTemplates {...props} />
}

export type PageProps = { organizationId: string; canManage: boolean }

const COLUMN = 'w-48 shrink-0 text-sm text-muted-foreground'

function AssetTypeTemplates({ organizationId, canManage }: PageProps) {
	const { t } = useTranslation()
	const compact = useCompactLayout() // No column headers: the column goes under the name
	const trpc = useTRPC()
	const onReorder = useReorderTemplates('assetTypeTemplate', organizationId)
	const { data } = useQuery(trpc.assetTypeTemplate.list.queryOptions({ organizationId }))
	const [editing, setEditing] = useState<AssetTypeTemplateRow | null>(null)
	const [deleting, setDeleting] = useState<AssetTypeTemplateRow | null>(null)

	return (
		<div className="flex flex-col gap-4">
			<TypesPageHead
				organizationId={organizationId}
				title={t('organizationWorkspace.nav.assetTypes')}
				subtitle={t('organizationWorkspace.modelsPage.assetTypesSubtitle')}
				catalog="asset"
				canManage={canManage}
				action={<CreateAssetTypeTemplateDialog organizationId={organizationId} disabled={false} />}
			/>
			<SortableEntityGrid
				layout="list"
				header={
					compact ? undefined : ( // Aligned on the rows: handle (when sortable), marker, then the name.
						<div
							className={cn(
								'flex items-center gap-3 bg-muted/50 py-2.5 pr-3 text-xs font-medium text-muted-foreground',
								canManage ? 'pl-20' : 'pl-12',
							)}
						>
							<span className="flex-1">{t('workspace.parametres.types.name')}</span>
							<Tooltip>
								<TooltipTrigger className={cn(COLUMN, 'flex items-center gap-1 text-xs')}>
									{t('workspace.parametres.types.profile')}
									<Info className="size-3.5" />
								</TooltipTrigger>
								<TooltipContent>{t('workspace.parametres.types.profileHint')}</TooltipContent>
							</Tooltip>
							<span className="w-8" />
						</div>
					)
				}
				items={data}
				emptyText={t('assetTypes.empty')}
				sortable={canManage}
				onReorder={onReorder}
				renderItem={(assetType) => {
					// An icon key from a newer app version falls back rather than render `undefined`.
					const Icon = ICON_COMPONENTS[assetType.icon] ?? ICON_COMPONENTS.Truck
					return (
						<TemplateRow
							item={assetType}
							marker={
								<span className="flex size-9 items-center justify-center rounded-md bg-muted">
									<Icon className="size-4" />
								</span>
							}
							name={assetType.name}
							canManage={canManage}
							onEdit={setEditing}
							onDelete={setDeleting}
						>
							<span className={cn(COLUMN, 'flex items-center gap-1.5')}>
								<Route className="size-3.5" />
								{t(`assetTypes.profileOptions.${assetType.profile}`)}
							</span>
						</TemplateRow>
					)
				}}
			/>
			<EditAssetTypeTemplateDialog
				assetTypeTemplate={editing}
				organizationId={organizationId}
				onOpenChange={(open) => !open && setEditing(null)}
			/>
			<DeleteAssetTypeTemplateDialog
				assetTypeTemplate={deleting}
				organizationId={organizationId}
				onOpenChange={(open) => !open && setDeleting(null)}
			/>
		</div>
	)
}

function PoiTypeTemplates({ organizationId, canManage }: PageProps) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const onReorder = useReorderTemplates('poiTypeTemplate', organizationId)
	const { data } = useQuery(trpc.poiTypeTemplate.list.queryOptions({ organizationId }))
	const [editing, setEditing] = useState<PoiTypeTemplateRow | null>(null)
	const [deleting, setDeleting] = useState<PoiTypeTemplateRow | null>(null)

	return (
		<div className="flex flex-col gap-4">
			<TypesPageHead
				organizationId={organizationId}
				title={t('organizationWorkspace.nav.poiTypes')}
				subtitle={t('organizationWorkspace.modelsPage.poiTypesSubtitle')}
				catalog="poi"
				canManage={canManage}
				action={
					<CreatePoiTypeTemplateDialog
						organizationId={organizationId}
						existingCount={data?.length ?? 0}
						disabled={false}
					/>
				}
			/>
			<SortableEntityGrid
				layout="list"
				items={data}
				emptyText={t('poiTypes.empty')}
				sortable={canManage}
				onReorder={onReorder}
				renderItem={(poiType) => {
					return (
						<TemplateRow
							item={poiType}
							marker={
								<span className="scale-150 px-2">
									<PoiMarkerBadge poi={{ dangerous: false }} poiType={poiType} />
								</span>
							}
							name={
								<>
									<span className="truncate">{poiType.name}</span>
									{poiType.dangerous && (
										<Badge variant="secondary" className="bg-destructive/10 text-destructive">
											{t('poiTypes.dangerousDefault')}
										</Badge>
									)}
								</>
							}
							canManage={canManage}
							onEdit={setEditing}
							onDelete={setDeleting}
						/>
					)
				}}
			/>
			<EditPoiTypeTemplateDialog
				poiTypeTemplate={editing}
				organizationId={organizationId}
				onOpenChange={(open) => !open && setEditing(null)}
			/>
			<DeletePoiTypeTemplateDialog
				poiTypeTemplate={deleting}
				organizationId={organizationId}
				onOpenChange={(open) => !open && setDeleting(null)}
			/>
		</div>
	)
}
