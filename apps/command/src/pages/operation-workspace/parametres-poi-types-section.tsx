import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SortableEntityGrid } from '@/components/sortable-entity-grid'
import { DeletePoiTypeDialog, type PoiTypeRow } from '@/components/type-dialogs'
import { useDiscardGuard } from '@/hooks/use-discard-guard'
import { useTRPC } from '@/lib/trpc'
import { useCompactLayout } from '@/lib/use-compact-layout'

import { useTypesAccess } from './parametres-access'
import { PoiTypeEditPanel } from './parametres-poi-type-panel'
import { PoiTypeLine } from './parametres-type-lines'
import { TypeRowMenu } from './parametres-type-row-menu'
import { countBy, useReorderTypes } from './parametres-types-sections'
import { rowMoves } from './phone/phone-settings-row'
import { useOperationWorkspace } from './workspace-context'

// op-10: the POI Types as a list with their real map marker, edited in a
// panel beside the list rather than in a dialog. Switching row, closing or
// leaving the page with something typed asks first.
export function PoiTypesSection() {
	const { t } = useTranslation()
	const ws = useOperationWorkspace()
	const trpc = useTRPC()
	const { canEdit, operationId } = useTypesAccess()
	const reorder = useReorderTypes('poi')
	const [selectedId, setSelectedId] = useState<string | null>(null)
	const [deleting, setDeleting] = useState<PoiTypeRow | null>(null)
	const { data: pois } = useQuery(trpc.poi.list.queryOptions({ operationId }))
	const usage = countBy(pois, (poi) => poi.poiTypeId)
	const selected = ws.poiTypes?.find((poiType) => poiType.id === selectedId) ?? null
	// On a phone the panel takes the list's place, rather than wrap below it.
	const compact = useCompactLayout()
	const ids = ws.poiTypes?.map((poiType) => poiType.id) ?? []
	// A Type deleted, or an Operation turned read-only, closes the panel: the edit could
	// not be saved anyway, so there is nothing left to guard.
	const [dirty, setDirty] = useState(false)
	const { guard, dialog } = useDiscardGuard(dirty && !!selected && canEdit, selected?.name)
	const select = (id: string | null) =>
		id !== selectedId &&
		guard(() => {
			setDirty(false)
			setSelectedId(id)
		})

	return (
		<div className="flex max-w-5xl flex-col gap-4">
			<div className="flex flex-wrap items-start gap-4">
				<div className="min-w-0 flex-1 basis-72" hidden={compact && !!selected && canEdit}>
					<SortableEntityGrid
						layout="list"
						items={ws.poiTypes}
						emptyText={t('poiTypes.empty')}
						sortable={canEdit && !compact}
						onReorder={reorder}
						renderItem={(poiType) => (
							<PoiTypeLine
								poiType={poiType}
								count={usage.get(poiType.id) ?? 0}
								compact={compact}
								selected={poiType.id === selectedId}
								onClick={canEdit ? () => select(poiType.id) : undefined}
								menu={
									canEdit && (
										<TypeRowMenu
											catalog="poi"
											typeId={poiType.id}
											name={poiType.name}
											onEdit={() => select(poiType.id)}
											onDelete={() => setDeleting(poiType)}
											moves={compact ? rowMoves(ids, poiType.id, reorder) : undefined}
										/>
									)
								}
							/>
						)}
					/>
				</div>
				{selected && canEdit && (
					<PoiTypeEditPanel
						key={selected.id}
						poiType={selected}
						onSaved={() => {
							setDirty(false)
							setSelectedId(null)
						}}
						onRequestClose={() => select(null)}
						onDirtyChange={setDirty}
						onDelete={() => setDeleting(selected)}
					/>
				)}
			</div>
			<DeletePoiTypeDialog
				poiType={deleting}
				operationId={operationId}
				onOpenChange={(open) => !open && setDeleting(null)}
			/>
			{dialog}
		</div>
	)
}
