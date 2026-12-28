import { type Dispatch, type SetStateAction, useEffect } from 'react'

interface Props {
	sheetVisible: boolean
	setSheetVisible: Dispatch<SetStateAction<boolean>>
	selectedPoiId: string | null
	selectedPoi: unknown
	assetSheetVisible: boolean
	setAssetSheetVisible: Dispatch<SetStateAction<boolean>>
	selectedAssetId: string | null
	selectedAssetMoyen: unknown
	zoneSheetVisible: boolean
	setZoneSheetVisible: Dispatch<SetStateAction<boolean>>
	selectedZoneId: string | null
	selectedZone: unknown
}

// If the selected POI/Asset/Zone disappears from underneath its own
// open sheet (deleted, or the 15s poll just hasn't caught up after a
// mutation elsewhere), close it instead of leaving the sheet's own
// `*Visible` flag stuck true — otherwise a later refetch that resolves the
// *same* id again (re-added POI, or a new dispatch reusing the id space)
// would silently reopen a sheet the user never asked to see again. Three
// identical-shaped effects, one per selection — consolidated here since
// they're the same rule three times over, not three different concerns.
export function useCloseStaleSheets({
	sheetVisible,
	setSheetVisible,
	selectedPoiId,
	selectedPoi,
	assetSheetVisible,
	setAssetSheetVisible,
	selectedAssetId,
	selectedAssetMoyen,
	zoneSheetVisible,
	setZoneSheetVisible,
	selectedZoneId,
	selectedZone,
}: Props) {
	// biome-ignore lint/correctness/useExhaustiveDependencies: setSheetVisible is useMapSheets' own useState setter, stable across renders like any setState.
	useEffect(() => {
		if (sheetVisible && selectedPoiId && !selectedPoi) {
			setSheetVisible(false)
		}
	}, [sheetVisible, selectedPoiId, selectedPoi])

	// Same "close a stale sheet" reasoning for a Moyen that dropped off the
	// map (stopped reporting) from underneath its own detail sheet.
	// biome-ignore lint/correctness/useExhaustiveDependencies: setAssetSheetVisible is useMapSheets' own useState setter, stable across renders like any setState.
	useEffect(() => {
		if (assetSheetVisible && selectedAssetId && !selectedAssetMoyen) {
			setAssetSheetVisible(false)
		}
	}, [assetSheetVisible, selectedAssetId, selectedAssetMoyen])

	// Same "close a stale sheet" reasoning as the POI effect above,
	// for a Zone that's been raised/deleted from underneath its own sheet.
	// biome-ignore lint/correctness/useExhaustiveDependencies: setZoneSheetVisible is useMapSheets' own useState setter, stable across renders like any setState.
	useEffect(() => {
		if (zoneSheetVisible && selectedZoneId && !selectedZone) {
			setZoneSheetVisible(false)
		}
	}, [zoneSheetVisible, selectedZoneId, selectedZone])
}
