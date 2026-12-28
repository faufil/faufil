// Paramètres › Calques: the Organization's
// Calque de référence Template catalog, copied into each Operation's own
// Calques at creation (see the Operation-tier tab in
// parametres-calques-section.tsx). The dense table (poignée/Calque/Source/
// Opacité/actions, design 2a) is the shared `MapLayerTable` both tiers render
// their catalog with — this panel owns the Organization-scoped query/mutation
// wiring; the page head and banner are those of every Modèles page.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
	AddMapLayerButton,
	DeleteMapLayerTemplateDialog,
	EditMapLayerTemplateDialog,
	type MapLayerTemplateRow,
} from '@/components/map-layer-dialogs'
import { MapLayerTable } from '@/components/map-layer-table'
import { useTRPC } from '@/lib/trpc'

import { ModelsPageHead } from './models-page-head'

export function LayersPanel({
	organizationId,
	canManage,
}: {
	organizationId: string
	canManage: boolean
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	const { data: layers } = useQuery(trpc.mapLayerTemplate.list.queryOptions({ organizationId }))
	const reorder = useMutation(
		trpc.mapLayerTemplate.reorder.mutationOptions({
			onSuccess: () =>
				queryClient.invalidateQueries({
					queryKey: trpc.mapLayerTemplate.list.queryKey({ organizationId }),
				}),
		}),
	)

	const [editingLayer, setEditingLayer] = useState<MapLayerTemplateRow | null>(null)
	const [deletingLayer, setDeletingLayer] = useState<MapLayerTemplateRow | null>(null)

	return (
		<div className="flex flex-col gap-4">
			<ModelsPageHead
				organizationId={organizationId}
				title={t('mapLayers.title')}
				subtitle={t('organizationWorkspace.modelsPage.referenceLayersSubtitle')}
				action={
					canManage && (
						<AddMapLayerButton tier={{ kind: 'organization', organizationId }} disabled={false} />
					)
				}
			/>

			<MapLayerTable
				layers={layers}
				canManage={canManage}
				onReorder={(orderedIds) => reorder.mutate({ organizationId, orderedIds })}
				onEdit={setEditingLayer}
				onDelete={setDeletingLayer}
				emptyTitle={t('mapLayers.empty')}
				emptyBody={t('mapLayers.emptyBody')}
			/>

			<EditMapLayerTemplateDialog
				mapLayerTemplate={editingLayer}
				organizationId={organizationId}
				onOpenChange={(open) => !open && setEditingLayer(null)}
			/>
			<DeleteMapLayerTemplateDialog
				mapLayerTemplate={deletingLayer}
				organizationId={organizationId}
				onOpenChange={(open) => !open && setDeletingLayer(null)}
			/>
		</div>
	)
}
