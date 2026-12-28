import type { OperationWorkspaceValue } from '@/pages/operation-workspace/workspace-context'

// The subset of the workspace context the nine CRUD dialogs (POI/Asset/Zone —
// delete, edit, assign) actually read and mutate. The state itself stays owned
// by the workspace context (the map and panels read/write it as well as the
// dialogs) — this hook only reshapes it into the `{ state, open, close }` shape
// `<WorkspaceDialogs>` renders from, it doesn't fork a second copy of it.
type WorkspaceDialogsSource = Pick<
	OperationWorkspaceValue,
	| 'deletingPoi'
	| 'setDeletingPoi'
	| 'editingPoi'
	| 'setEditingPoi'
	| 'assigningPoi'
	| 'setAssigningPoi'
	| 'editingAsset'
	| 'setEditingAsset'
	| 'deletingAsset'
	| 'setDeletingAsset'
	| 'assigningPoiToAssetIds'
	| 'setAssigningPoiToAssetIds'
	| 'deletingAssetIds'
	| 'setDeletingAssetIds'
	| 'deletingZone'
	| 'setDeletingZone'
	| 'editingZone'
	| 'setEditingZone'
>

export function useWorkspaceDialogs(ws: WorkspaceDialogsSource) {
	const state = {
		deletingPoi: ws.deletingPoi,
		editingPoi: ws.editingPoi,
		assigningPoi: ws.assigningPoi,
		editingAsset: ws.editingAsset,
		deletingAsset: ws.deletingAsset,
		assigningPoiToAssetIds: ws.assigningPoiToAssetIds,
		deletingAssetIds: ws.deletingAssetIds,
		deletingZone: ws.deletingZone,
		editingZone: ws.editingZone,
	}
	const open = {
		deletePoi: ws.setDeletingPoi,
		editPoi: ws.setEditingPoi,
		assignPoi: ws.setAssigningPoi,
		editAsset: ws.setEditingAsset,
		deleteAsset: ws.setDeletingAsset,
		assignPoiToAsset: ws.setAssigningPoiToAssetIds,
		deleteAssets: ws.setDeletingAssetIds,
		deleteZone: ws.setDeletingZone,
		editZone: ws.setEditingZone,
	}
	const close = {
		deletePoi: () => ws.setDeletingPoi(null),
		editPoi: () => ws.setEditingPoi(null),
		assignPoi: () => ws.setAssigningPoi(null),
		editAsset: () => ws.setEditingAsset(null),
		deleteAsset: () => ws.setDeletingAsset(null),
		assignPoiToAsset: () => ws.setAssigningPoiToAssetIds([]),
		deleteAssets: () => ws.setDeletingAssetIds([]),
		deleteZone: () => ws.setDeletingZone(null),
		editZone: () => ws.setEditingZone(null),
	}
	return { state, open, close }
}

export type WorkspaceDialogsState = ReturnType<typeof useWorkspaceDialogs>['state']
export type WorkspaceDialogsClose = ReturnType<typeof useWorkspaceDialogs>['close']
