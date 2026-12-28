import {
	type OperationPerimeter,
	computeMapFraming,
	perimeterSuggestionFromFraming,
} from '@faufil/domain'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { useTRPC } from '@/lib/trpc'

type LatLon = { lat: number; lon: number }
type MaybeLatLon = { lat: number | null; lon: number | null }

// The Périmètre drawn or adjusted on the map: the suggestion
// offered while drawing, and the `operation.update` that saves it.
export function usePerimeterEditing({
	operationId,
	initial,
	pois,
	onDrawPerimeterModeChange,
}: {
	operationId: string
	initial: readonly LatLon[] | undefined
	pois: readonly MaybeLatLon[] | undefined
	onDrawPerimeterModeChange: (active: boolean) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	// Same Cadrage→suggestion conversion as the Réglages card
	// (parametres-reglages-section.tsx), computed from the same `initial`/`pois`
	// queries this map already runs for its own first-load framing — no
	// new fetch needed to offer the same suggestion here.
	const perimeterSuggestion = useMemo<OperationPerimeter | null>(() => {
		const points = [
			...(initial ?? []).map((position) => ({ lat: position.lat, lon: position.lon })),
			...(pois ?? [])
				.filter((poi): poi is LatLon => poi.lat !== null && poi.lon !== null)
				.map((poi) => ({ lat: poi.lat, lon: poi.lon })),
		]
		return perimeterSuggestionFromFraming(computeMapFraming(points))
	}, [initial, pois])

	const updatePerimeter = useMutation(
		trpc.operation.update.mutationOptions({
			onSuccess: () => {
				queryClient.invalidateQueries({
					queryKey: trpc.operation.get.queryKey({ id: operationId }),
				})
				onDrawPerimeterModeChange(false)
			},
			onError: () => toast.error(t('workspace.parametres.perimeterInvalidRectangle')),
		}),
	)

	return { perimeterSuggestion, updatePerimeter }
}
