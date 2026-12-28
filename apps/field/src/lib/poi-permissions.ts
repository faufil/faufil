import type { OperationRole } from '@faufil/domain'

// Mirror of the server's `requirePoiWriteScope` (packages/shared poi.ts):
// a POI's edit/delete actions are offered to an Operation Admin/Éditeur
// unconditionally, or to the POI's own author for their own POI only (the field
// self-service door stamps `createdByUserId`; PC-created POIs have none). Kept
// pure and separate from the map/sheet so the "which actions for whom on which
// POI" decision is unit-tested without a render — and so nothing the sheet shows
// can ever come back as a server 403. The author right is independent of the
// current role (matching the server), so it survives a later role change.
export function canModifyPoi(params: {
	myRole: OperationRole | null | undefined
	currentUserId: string | null | undefined
	poiCreatedByUserId: string | null
}): boolean {
	const { myRole, currentUserId, poiCreatedByUserId } = params
	if (myRole === 'ADMIN' || myRole === 'EDITOR') return true
	return poiCreatedByUserId != null && currentUserId != null && poiCreatedByUserId === currentUserId
}
