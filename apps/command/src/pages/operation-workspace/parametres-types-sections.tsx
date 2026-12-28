import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Info } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SortableEntityGrid } from '@/components/sortable-entity-grid'
import {
	type AssetTypeRow,
	CreateAssetTypeDialog,
	CreatePoiTypeDialog,
	CreateZoneTypeDialog,
	DeleteAssetTypeDialog,
	EditAssetTypeDialog,
} from '@/components/type-dialogs'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTRPC } from '@/lib/trpc'
import { useCompactLayout } from '@/lib/use-compact-layout'
import { cn } from '@/lib/utils'

import { useTypesAccess } from './parametres-access'
import { AssetTypeLine, COLUMN } from './parametres-type-lines'
import { TypeRowMenu } from './parametres-type-row-menu'
import type { TypeCatalog } from './parametres-types-banner'
import { rowMoves } from './phone/phone-settings-row'
import { useOperationWorkspace } from './workspace-context'

export { COLUMN, TypeRow } from './parametres-type-lines'

// The three Type pages of the Operation settings, as lists (op-10, op-11).
// The POI page, with its side editor, is in parametres-poi-types-section.tsx, the Zone
// page in parametres-zone-types-section.tsx.

export function countBy<T>(items: T[] | undefined, key: (item: T) => string) {
	const counts = new Map<string, number>()
	for (const item of items ?? []) counts.set(key(item), (counts.get(key(item)) ?? 0) + 1)
	return counts
}

export function useReorderTypes(catalog: TypeCatalog) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const { operationId } = useOperationWorkspace()
	const routers = { asset: trpc.assetType, poi: trpc.poiType, zone: trpc.zoneType }
	const options = {
		onSuccess: () =>
			queryClient.invalidateQueries({ queryKey: routers[catalog].list.queryKey({ operationId }) }),
	}
	const reorder = {
		asset: useMutation(trpc.assetType.reorder.mutationOptions(options)),
		poi: useMutation(trpc.poiType.reorder.mutationOptions(options)),
		zone: useMutation(trpc.zoneType.reorder.mutationOptions(options)),
	}[catalog]
	return (orderedIds: string[]) => reorder.mutate({ operationId, orderedIds })
}

// The page's create button, in the settings header (op-10, op-11).
export function TypesCreateButton({ section }: { section: string }) {
	const ws = useOperationWorkspace()
	const { canEdit, operationId } = useTypesAccess()
	if (!canEdit) return null
	if (section === 'types-moyens')
		return <CreateAssetTypeDialog operationId={operationId} disabled={false} />
	if (section === 'types-zones')
		return <CreateZoneTypeDialog operationId={operationId} disabled={false} />
	if (section !== 'types-poi') return null
	return (
		<CreatePoiTypeDialog
			operationId={operationId}
			existingCount={ws.poiTypes?.length ?? 0}
			disabled={false}
		/>
	)
}

export function AssetTypesSection() {
	const { t } = useTranslation()
	const ws = useOperationWorkspace()
	const { canEdit, operationId } = useTypesAccess()
	const reorder = useReorderTypes('asset')
	const [editing, setEditing] = useState<AssetTypeRow | null>(null)
	const [deleting, setDeleting] = useState<AssetTypeRow | null>(null)
	const usage = countBy(ws.assets, (asset) => asset.assetTypeId)
	const compact = useCompactLayout()
	const ids = (ws.assetTypes ?? []).map((assetType) => assetType.id)

	return (
		<div className="flex max-w-5xl flex-col gap-4">
			{!compact && <AssetTypesHead />}
			<SortableEntityGrid
				layout="list"
				items={ws.assetTypes}
				emptyText={t('assetTypes.empty')}
				sortable={canEdit && !compact}
				onReorder={reorder}
				renderItem={(assetType) => (
					<AssetTypeLine
						assetType={assetType}
						count={usage.get(assetType.id) ?? 0}
						compact={compact}
						menu={
							canEdit && (
								<TypeRowMenu
									catalog="asset"
									typeId={assetType.id}
									name={assetType.name}
									onEdit={() => setEditing(assetType)}
									onDelete={() => setDeleting(assetType)}
									moves={compact ? rowMoves(ids, assetType.id, reorder) : undefined}
								/>
							)
						}
					/>
				)}
			/>
			<EditAssetTypeDialog
				assetType={editing}
				operationId={operationId}
				onOpenChange={(open) => !open && setEditing(null)}
			/>
			<DeleteAssetTypeDialog
				assetType={deleting}
				operationId={operationId}
				onOpenChange={(open) => !open && setDeleting(null)}
			/>
		</div>
	)
}

// The column headers of the Moyen Types, aligned on the rows. Not on a phone, where the
// columns go into each row's detail line.
function AssetTypesHead() {
	const { t } = useTranslation()
	return (
		<div className="flex items-center gap-3 pr-3 pl-[4.25rem] text-xs font-medium text-muted-foreground">
			<span className="flex-1">{t('workspace.parametres.types.name')}</span>
			<Tooltip>
				<TooltipTrigger className={cn(COLUMN, 'flex items-center gap-1')}>
					{t('workspace.parametres.types.profile')}
					<Info className="size-3.5" />
				</TooltipTrigger>
				<TooltipContent>{t('workspace.parametres.types.profileHint')}</TooltipContent>
			</Tooltip>
			<span className="w-28 shrink-0">{t('workspace.parametres.types.usedBy')}</span>
			<span className="w-8" />
		</div>
	)
}
