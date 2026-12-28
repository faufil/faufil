import { useWorkspaceLayout } from './phone-layout'
import { usePoiPlacement } from './phone-poi-pin'
import { useMoyenTouch, usePhoneSelectionMode } from './use-phone-selection-mode'
import { usePhoneSheet } from './use-phone-sheet'

export { revealingMapLocate } from './use-phone-sheet'

/** What the workspace holds for a phone: the panel's height, the layout, the selection mode, what
 * touching a Moyen on the map does, and the pin of a point being added. */
export function usePhoneWorkspace(
	operationId: string,
	selection: { clearAssetSelection: () => void; toggleAssetSelection: (assetId: string) => void },
) {
	const phoneSheet = usePhoneSheet()
	const layout = useWorkspaceLayout()
	const { clearAssetSelection: clearSelection, toggleAssetSelection: toggleSelection } = selection
	const phoneSelection = usePhoneSelectionMode({ operationId, layout, clearSelection })
	const { selecting } = phoneSelection
	const touchMoyen = useMoyenTouch({ operationId, layout, selecting, toggleSelection })
	return { phoneSheet, layout, phoneSelection, touchMoyen, poiPlacement: usePoiPlacement() }
}
