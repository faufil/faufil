import { useQueryClient } from '@tanstack/react-query'

import { markOwnTourGesture } from '../lib/tour-own-gesture'
import { useTRPC } from '../lib/trpc'

// What a crew gesture on its Tournée refreshes (`useTourGestures`).
export function useTourRefresh(operationId: string) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	const refetchTour = () =>
		queryClient.invalidateQueries({ queryKey: trpc.tour.list.queryKey({ operationId }) })
	// An edit of the planned stops: its echo isn't news for the « Tournée mise à jour » line.
	const refreshTour = () => {
		markOwnTourGesture()
		return refetchTour()
	}
	const refreshDispatch = () =>
		Promise.all(
			[
				trpc.poiAssignment.myCurrent.queryKey({ operationId }),
				trpc.poiAssignment.listActive.queryKey({ operationId }),
				trpc.poiAssignment.listRoutes.queryKey({ operationId }),
			].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
		)
	return { refetchTour, refreshTour, refreshDispatch }
}
