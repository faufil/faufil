import { getRouteApi, useNavigate } from '@tanstack/react-router'
import { useEffect } from 'react'

const routeApi = getRouteApi('/app-layout/operations/$operationId/operation-map-layout/equipes')

// Opening a sheet pushes `?asset=…` onto the history, so the browser's
// back button returns to the list; `person` opens one of its crew over it. Usable
// from any map tab (the map's context menu).
export function useOpenAssetSheet(operationId: string) {
	const navigate = useNavigate()
	return (assetId: string | undefined, person?: string, replace = false) =>
		navigate({
			to: '/operations/$operationId/equipes',
			params: { operationId },
			search: (prev) => ({ ...prev, asset: assetId, tab: undefined, person }),
			replace,
		})
}

// The sheet as Pilotage reads it from its address. A Moyen that no longer exists (deleted
// while the sheet was open, or a stale link) sends back to the list.
export function useAssetSheetRoute(operationId: string, knownAssets: { id: string }[] | undefined) {
	const { asset, person } = routeApi.useSearch()
	const open = useOpenAssetSheet(operationId)
	const missing =
		asset !== undefined && knownAssets !== undefined && !knownAssets.some((a) => a.id === asset)

	// biome-ignore lint/correctness/useExhaustiveDependencies: open is rebuilt every render.
	useEffect(() => {
		if (missing) open(undefined, undefined, true)
	}, [missing])

	return {
		assetId: missing ? undefined : asset,
		personId: missing ? undefined : person,
		onOpen: (assetId: string, personId?: string) => open(assetId, personId),
		// « ← Pilotage » is a link to the list.
		onClose: () => open(undefined),
		// Someone no longer in the Operation sends back to the Moyen's sheet.
		onLeavePerson: () => asset && open(asset, undefined, true),
	}
}
export type AssetSheetRoute = ReturnType<typeof useAssetSheetRoute>
