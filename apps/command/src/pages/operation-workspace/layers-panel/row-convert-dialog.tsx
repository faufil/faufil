import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import type { LayerRow } from '@/lib/layer-tree/tree'
import type { WireLayerTree } from '@/lib/layer-tree/types'

import { ConvertFeatureDialog } from './convert-feature-dialog'
import { convertTargetOf } from './layer-row-menu'

interface TypeOption {
	id: string
	name: string
}

// « Convertir en POI / Zone » from an Objet's ⋯ menu: the same dialog and
// result as the Objet's sheet.
export function RowConvertDialog({
	operationId,
	row,
	tree,
	poiTypes,
	zoneTypes,
	onClose,
	onLocate,
	onConverted,
}: {
	operationId: string
	row: LayerRow | null
	tree: WireLayerTree | undefined
	poiTypes: TypeOption[]
	zoneTypes: TypeOption[]
	onClose: () => void
	onLocate: (kind: 'poi' | 'zone', id: string) => void
	onConverted: () => void
}) {
	const { t } = useTranslation()
	const target = row ? convertTargetOf(row) : null
	if (!tree || !row || row.kind !== 'feature' || !target) return null
	const { feature } = row
	return (
		<ConvertFeatureDialog
			operationId={operationId}
			open
			onOpenChange={(open) => {
				if (!open) onClose()
			}}
			featureId={feature.id}
			featureName={feature.name || t(`workspace.layerDraw.defaultName.${feature.geometry.type}`)}
			layerName={tree.layers.find((layer) => layer.id === feature.layerId)?.name ?? ''}
			target={target}
			types={target === 'poi' ? poiTypes : zoneTypes}
			onConverted={(result) => {
				onConverted()
				onLocate(result.kind, result.id)
				toast.success(t(`workspace.layerFeature.convert.done.${result.kind}`))
			}}
		/>
	)
}
