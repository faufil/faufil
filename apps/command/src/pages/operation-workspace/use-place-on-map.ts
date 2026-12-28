import { useMutation } from '@tanstack/react-query'

import { useInvalidateOnSuccess } from '@/hooks/use-invalidate-on-success'
import { useTRPC } from '@/lib/trpc'

import { DEFAULT_MAP_CENTER } from './default-map-center'

interface UsePlaceOnMapParams {
	operationId: string
	// The map's viewport center; DEFAULT_MAP_CENTER before the map ever reported one.
	viewportCenter: { lat: number; lon: number } | undefined
	operationClosed: boolean
}

// "Placer sur la carte": drops a Moyen with no position at the viewport center; the
// row then offers "Localiser". Returns the row's handler for a Moyen, or null on a closed
// Operation, which refuses manual positions.
export function usePlaceOnMap({
	operationId,
	viewportCenter,
	operationClosed,
}: UsePlaceOnMapParams) {
	const trpc = useTRPC()
	const invalidateCurrentPositions = useInvalidateOnSuccess(
		trpc.position.listCurrent.queryKey({ operationId }),
	)
	const setManualPosition = useMutation(
		trpc.position.setManualPosition.mutationOptions({ onSuccess: invalidateCurrentPositions }),
	)
	const center = viewportCenter ?? DEFAULT_MAP_CENTER
	return (assetId: string) =>
		operationClosed ? null : () => setManualPosition.mutate({ operationId, assetId, ...center })
}
