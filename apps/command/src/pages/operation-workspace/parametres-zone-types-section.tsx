import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SortableEntityGrid } from '@/components/sortable-entity-grid'
import {
	DeleteZoneTypeDialog,
	EditZoneTypeDialog,
	type ZoneTypeRow,
} from '@/components/type-dialogs'
import { useTRPC } from '@/lib/trpc'
import { useCompactLayout } from '@/lib/use-compact-layout'
import { cn } from '@/lib/utils'

import { useTypesAccess } from './parametres-access'
import { COLUMN, ZoneTypeLine } from './parametres-type-lines'
import { TypeRowMenu } from './parametres-type-row-menu'
import { countBy, useReorderTypes } from './parametres-types-sections'
import { rowMoves } from './phone/phone-settings-row'
import { useOperationWorkspace } from './workspace-context'

export { ZoneRouteEffectCell } from './parametres-type-lines'

// The Zone Types of the Operation settings, with what each does to routes.

export function ZoneTypesSection() {
	const { t } = useTranslation()
	const ws = useOperationWorkspace()
	const trpc = useTRPC()
	const { canEdit, operationId } = useTypesAccess()
	const reorder = useReorderTypes('zone')
	const [editing, setEditing] = useState<ZoneTypeRow | null>(null)
	const [deleting, setDeleting] = useState<ZoneTypeRow | null>(null)
	const { data: zones } = useQuery(trpc.zone.list.queryOptions({ operationId }))
	const usage = countBy(zones, (zone) => zone.zoneTypeId)
	const compact = useCompactLayout()
	const ids = ws.zoneTypes?.map((zoneType) => zoneType.id) ?? []

	return (
		<div className="flex max-w-5xl flex-col gap-4">
			<SortableEntityGrid
				layout="list"
				header={
					!compact && (
						// Aligned on the rows: handle (when sortable), marker, then the name.
						<div
							className={cn(
								'flex items-center gap-3 bg-muted/50 py-2.5 pr-3 text-xs font-medium text-muted-foreground',
								canEdit ? 'pl-20' : 'pl-12',
							)}
						>
							<span className="flex-1">{t('workspace.parametres.types.name')}</span>
							<span className={COLUMN}>{t('workspace.parametres.types.routes')}</span>
							<span className="w-28 shrink-0">{t('workspace.parametres.types.usedBy')}</span>
							<span className="w-8" />
						</div>
					)
				}
				items={ws.zoneTypes}
				emptyText={t('zoneTypes.empty')}
				sortable={canEdit && !compact}
				onReorder={reorder}
				renderItem={(zoneType) => (
					<ZoneTypeLine
						zoneType={zoneType}
						count={usage.get(zoneType.id) ?? 0}
						compact={compact}
						menu={
							canEdit && (
								<TypeRowMenu
									catalog="zone"
									typeId={zoneType.id}
									name={zoneType.name}
									onEdit={() => setEditing(zoneType)}
									onDelete={() => setDeleting(zoneType)}
									moves={compact ? rowMoves(ids, zoneType.id, reorder) : undefined}
								/>
							)
						}
					/>
				)}
			/>
			<EditZoneTypeDialog
				zoneType={editing}
				operationId={operationId}
				onOpenChange={(open) => !open && setEditing(null)}
			/>
			<DeleteZoneTypeDialog
				zoneType={deleting}
				operationId={operationId}
				onOpenChange={(open) => !open && setDeleting(null)}
			/>
		</div>
	)
}
