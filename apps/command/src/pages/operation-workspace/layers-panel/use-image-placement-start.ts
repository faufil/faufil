import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { isAcceptedLayerImage } from '@/lib/layer-image-api'
import type { LayerRow } from '@/lib/layer-tree/tree'
import type { WireLayerSource } from '@/lib/layer-tree/types'

import { layerImageQuery } from '../map-reference-images'
import type { useImagePlacement } from '../use-image-placement'

const ERRORS = 'workspace.layersPanel.imagePlacement.errors'

type SelectableTree = { layers: { id: string }[] } | undefined

// The two ways into placing an image: a PNG or JPG dropped in the
// import wizard, or « Re-caler » on an Image calée of the tree.
export function useImagePlacementStart(session: ReturnType<typeof useImagePlacement>) {
	const { t } = useTranslation()
	const queryClient = useQueryClient()

	// A new image goes into the selected Calque, else at the root.
	async function fromFile(file: File, tree: SelectableTree, selectedId: string | null) {
		const refused = isAcceptedLayerImage(file)
		if (refused) {
			toast.error(t(`${ERRORS}.${refused}`))
			return
		}
		const parentLayerId = tree?.layers.some((layer) => layer.id === selectedId) ? selectedId : null
		try {
			await session.startNew(file, parentLayerId)
		} catch {
			toast.error(t(`${ERRORS}.not-an-image`))
		}
	}

	async function fromSource(source: WireLayerSource) {
		try {
			// The same cached file the map draws the image with.
			const image = await queryClient.fetchQuery(layerImageQuery(source.id))
			await session.startExisting(source, image)
		} catch {
			toast.error(t(`${ERRORS}.unknown`))
		}
	}

	return {
		fromFile,
		// « Re-caler » from the row menu of an Image calée.
		fromRow: (row: LayerRow) => {
			if (row.kind === 'source') void fromSource(row.source)
		},
	}
}
