import { useState } from 'react'

import { PlaceByCoordinatesDialog, type PlacedAsset } from './place-by-coordinates-dialog'

interface MapPositionRow {
	lat: number
	lon: number
	lastCapturedAt: string
}

// « Placer par coordonnées » in a Moyen's actions, with the rights of placing it by
// hand: nobody on a closed Operation, never an Observateur. The menu adds the edit
// scope of the Moyen's Organisation. The window exists without any SMS number: it
// serves the radio too.
export function usePlaceByCoordinates({
	operationId,
	operationClosed,
	isReadOnlyViewer,
	assets,
	positionByAsset,
}: {
	operationId: string
	operationClosed: boolean
	isReadOnlyViewer: boolean
	assets: { id: string; name: string }[]
	positionByAsset: Map<string, MapPositionRow>
}) {
	const [placing, setPlacing] = useState<PlacedAsset | null>(null)

	const forAsset = (assetId: string) => {
		const asset = assets.find((candidate) => candidate.id === assetId)
		if (operationClosed || isReadOnlyViewer || !asset) return null
		return () => {
			const position = positionByAsset.get(assetId)
			const mapPosition = position && {
				lat: position.lat,
				lon: position.lon,
				capturedAt: new Date(position.lastCapturedAt),
			}
			setPlacing({ id: asset.id, name: asset.name, mapPosition })
		}
	}

	const dialog = placing && (
		<PlaceByCoordinatesDialog
			operationId={operationId}
			asset={placing}
			onClose={() => setPlacing(null)}
		/>
	)
	return { forAsset, dialog }
}
