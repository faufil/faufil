import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { useTRPC } from '@/lib/trpc'

import { useRoutingView } from './use-routing-view'

export interface RoutingPanelProps {
	operationId: string
	assets: { id: string; name: string; paused?: boolean }[]
	// Admin or Éditeur of an open Operation: everyone else reads.
	canManage: boolean
	onCenter: (points: { lat: number; lon: number }[]) => void
	// Opens « Nouveau routage », with `assetId` alone ticked when given.
	onNewRouting: (assetId?: string) => void
}

// What the Routage panel shows and does, drawn by `RoutingPanel` on the desktop and
// `PhoneRoutingPanel` on a phone.
export function useRoutingPanel(operationId: string, assets: RoutingPanelProps['assets']) {
	const { t, i18n } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const routing = useRoutingView(operationId, assets)
	const { cards, pointCount, estimatedEnd } = routing

	const refresh = () => {
		queryClient.invalidateQueries({ queryKey: trpc.tour.list.queryKey({ operationId }) })
		queryClient.invalidateQueries({
			queryKey: trpc.poiAssignment.listActive.queryKey({ operationId }),
		})
	}
	const deleteTour = useMutation(trpc.tour.delete.mutationOptions({ onSuccess: refresh }))
	const deleteAll = useMutation(trpc.tour.deleteAll.mutationOptions({ onSuccess: refresh }))
	const reorder = useMutation(trpc.tour.reorder.mutationOptions({ onSuccess: refresh }))
	const advance = useMutation(trpc.tour.advance.mutationOptions({ onSuccess: refresh }))

	const formatTime = (time: number) =>
		new Date(time).toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit' })
	const summary = [
		t('workspace.routing.tourCount', { count: cards.length }),
		t('workspace.routing.poiCount', { count: pointCount }),
		...(estimatedEnd === null
			? []
			: [t('workspace.routing.estimatedEnd', { time: formatTime(estimatedEnd) })]),
	].join(' · ')

	return {
		...routing,
		summary,
		formatTime,
		hasStops: cards.some((card) => card.points.some((point) => point.stopId !== null)),
		pending: reorder.isPending || advance.isPending || deleteTour.isPending,
		deleteAllPending: deleteAll.isPending,
		deleteTour: (assetId: string) => deleteTour.mutate({ assetId }),
		deleteAll: () => deleteAll.mutate({ operationId }),
		reorder: (assetId: string, stopIds: string[]) => reorder.mutate({ assetId, stopIds }),
		advance: (assetId: string) => advance.mutate({ assetId }),
	}
}
