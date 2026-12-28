import { type Dispatch, type SetStateAction, useState } from 'react'

import type { PendingPoi } from '../lib/pending-poi'
import { IDLE, type PoiCreationState } from '../lib/poi-creation-flow'
import { EMPTY_TOAST_QUEUE, type ToastQueueState } from '../lib/toast-queue'

export interface MapSheetsState {
	// Kept set after close (not nulled) so each sheet's content
	// doesn't flash empty while its Modal's slide-out animation is still
	// playing — see the original inline state's own comment.
	selectedPoiId: string | null
	setSelectedPoiId: Dispatch<SetStateAction<string | null>>
	sheetVisible: boolean
	setSheetVisible: Dispatch<SetStateAction<boolean>>

	selectedAssetId: string | null
	setSelectedAssetId: Dispatch<SetStateAction<string | null>>
	assetSheetVisible: boolean
	setAssetSheetVisible: Dispatch<SetStateAction<boolean>>

	selectedZoneId: string | null
	setSelectedZoneId: Dispatch<SetStateAction<string | null>>
	zoneSheetVisible: boolean
	setZoneSheetVisible: Dispatch<SetStateAction<boolean>>

	// The field POI creation flow's own state machine
	// (lib/poi-creation-flow.ts); this hook only owns where it's held.
	poiFlow: PoiCreationState
	setPoiFlow: Dispatch<SetStateAction<PoiCreationState>>

	// tap-to-edit/tap-to-delete for an existing POI. `createdPoiId`
	// (the create-then-edit flow) is kept distinct from `editingPoiId` (a
	// deliberate edit) though both feed CreatePoiSheet.
	createdPoiId: string | null
	setCreatedPoiId: Dispatch<SetStateAction<string | null>>
	editingPoiId: string | null
	setEditingPoiId: Dispatch<SetStateAction<string | null>>
	deletingPoiId: string | null
	setDeletingPoiId: Dispatch<SetStateAction<string | null>>

	// POIs drawn before the server has answered.
	pendingPois: PendingPoi[]
	setPendingPois: Dispatch<SetStateAction<PendingPoi[]>>

	// The transient-message queue (lib/toast-queue.ts).
	toasts: ToastQueueState
	setToasts: Dispatch<SetStateAction<ToastQueueState>>
}

// The nine `useState` of MapScreen's sheet/selection registry
// (selectedPoiId, selectedAssetId, selectedZoneId, poiFlow, createdPoiId,
// editingPoiId, deletingPoiId, pendingPois, toasts — plus each sheet's own
// `*Visible` flag), consolidated here so "what state drives which sheet"
// reads as one block instead of being interleaved with query declarations,
// mutations and handlers across ~250 lines.
//
// Pure state relocation, no behavior change: opening one sheet does not
// close the others today (each `*Visible` flag is independent, toggled only
// by its own marker-tap handler and its own sheet's `onClose`), and this
// hook preserves that exactly rather than introducing a new coordination
// rule under the same commit as a refactor. The nine setters now living
// together is what would make adding that rule a small, testable change
// later, if it's ever decided.
export function useMapSheets(): MapSheetsState {
	const [selectedPoiId, setSelectedPoiId] = useState<string | null>(null)
	const [sheetVisible, setSheetVisible] = useState(false)

	const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null)
	const [assetSheetVisible, setAssetSheetVisible] = useState(false)

	const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null)
	const [zoneSheetVisible, setZoneSheetVisible] = useState(false)

	const [poiFlow, setPoiFlow] = useState<PoiCreationState>(IDLE)

	const [createdPoiId, setCreatedPoiId] = useState<string | null>(null)
	const [editingPoiId, setEditingPoiId] = useState<string | null>(null)
	const [deletingPoiId, setDeletingPoiId] = useState<string | null>(null)

	const [pendingPois, setPendingPois] = useState<PendingPoi[]>([])

	const [toasts, setToasts] = useState<ToastQueueState>(EMPTY_TOAST_QUEUE)

	return {
		selectedPoiId,
		setSelectedPoiId,
		sheetVisible,
		setSheetVisible,
		selectedAssetId,
		setSelectedAssetId,
		assetSheetVisible,
		setAssetSheetVisible,
		selectedZoneId,
		setSelectedZoneId,
		zoneSheetVisible,
		setZoneSheetVisible,
		poiFlow,
		setPoiFlow,
		createdPoiId,
		setCreatedPoiId,
		editingPoiId,
		setEditingPoiId,
		deletingPoiId,
		setDeletingPoiId,
		pendingPois,
		setPendingPois,
		toasts,
		setToasts,
	}
}
