import type { ZoneTypeRow } from '@/components/type-dialogs'
import type { WorkspaceDialogsClose, WorkspaceDialogsState } from '@/hooks/use-workspace-dialogs'

import {
	type AssetRow,
	type AssetTypeRow,
	AssignAssetsToPoiDialog,
	AssignPoiToAssetDialog,
	DeleteAssetDialog,
	DeleteAssetsDialog,
	DeletePoiDialog,
	EditAssetDialog,
	EditPoiDialog,
	type PoiTypeRow,
	type TeamRow,
} from './dialogs'
import { DeleteZoneDialog, EditZoneDialog } from './zone-dialogs'

interface WorkspaceDialogsProps {
	operationId: string
	state: WorkspaceDialogsState
	onClose: WorkspaceDialogsClose
	poiTypes: PoiTypeRow[]
	assets: AssetRow[]
	teams: TeamRow[]
	statuses: { id: string; label: string | null }[]
	assetTypes: AssetTypeRow[]
	zoneTypes: ZoneTypeRow[]
	selectedAssetIds: ReadonlySet<string>
	onAssetSelectionCleared: () => void
}

// The `onOpenChange={(open) => !open && close()}` idiom every one of these nine
// dialogs shares, written once instead of nine times.
function closeWhenClosed(close: () => void) {
	return (open: boolean) => {
		if (!open) close()
	}
}

// The nine shared CRUD dialogs the Operation workspace shell renders
// (POI/Asset/Zone: delete, edit, assign), pulled out of OperationDetailPage.
// Purely presentational: every open-state lives in the workspace context via
// `useWorkspaceDialogs`, this component only wires it to the dialogs.
export function WorkspaceDialogs({
	operationId,
	state,
	onClose,
	poiTypes,
	assets,
	teams,
	statuses,
	assetTypes,
	zoneTypes,
	selectedAssetIds,
	onAssetSelectionCleared,
}: WorkspaceDialogsProps) {
	// One Moyen sent from its own menu leaves the selection alone.
	function clearSelectionIfSent() {
		const sent = state.assigningPoiToAssetIds
		if (sent.length === selectedAssetIds.size && sent.every((id) => selectedAssetIds.has(id))) {
			onAssetSelectionCleared()
		}
	}

	return (
		<>
			<DeletePoiDialog
				poi={state.deletingPoi}
				operationId={operationId}
				onOpenChange={closeWhenClosed(onClose.deletePoi)}
			/>
			<EditPoiDialog
				poi={state.editingPoi}
				operationId={operationId}
				poiTypes={poiTypes}
				onOpenChange={closeWhenClosed(onClose.editPoi)}
			/>
			<AssignAssetsToPoiDialog
				poi={state.assigningPoi}
				assets={assets}
				operationId={operationId}
				onOpenChange={closeWhenClosed(onClose.assignPoi)}
			/>
			<EditAssetDialog
				asset={state.editingAsset}
				operationId={operationId}
				teams={teams}
				statuses={statuses}
				assetTypes={assetTypes}
				onOpenChange={closeWhenClosed(onClose.editAsset)}
			/>
			<DeleteAssetDialog
				asset={state.deletingAsset}
				operationId={operationId}
				onOpenChange={closeWhenClosed(onClose.deleteAsset)}
			/>
			<AssignPoiToAssetDialog
				assetIds={state.assigningPoiToAssetIds}
				operationId={operationId}
				onOpenChange={closeWhenClosed(onClose.assignPoiToAsset)}
				onAssigned={clearSelectionIfSent}
			/>
			<DeleteAssetsDialog
				assetIds={state.deletingAssetIds}
				operationId={operationId}
				onOpenChange={closeWhenClosed(onClose.deleteAssets)}
				onDeleted={onAssetSelectionCleared}
			/>
			<DeleteZoneDialog
				zone={state.deletingZone}
				operationId={operationId}
				onOpenChange={closeWhenClosed(onClose.deleteZone)}
			/>
			<EditZoneDialog
				zone={state.editingZone}
				operationId={operationId}
				zoneTypes={zoneTypes}
				onOpenChange={closeWhenClosed(onClose.editZone)}
			/>
		</>
	)
}
