import type { ComponentProps, ReactNode } from 'react'

import { type AssetDetail, AssetDetailSheet } from '../components/AssetDetailSheet'
import { CreatePoiSheet } from '../components/CreatePoiSheet'
import { DeletePoiConfirmSheet } from '../components/DeletePoiConfirmSheet'
import { PoiDestinationSheet } from '../components/PoiDestinationSheet'
import { ToastHost } from '../components/ToastHost'
import { ZoneDetailsSheet } from '../components/ZoneDetailsSheet'
import { BackToMessagesButton } from './MapScreen.MessagePlace'
import { MAP_TOAST_BOTTOM_PX } from './MapScreen.styles'

interface Props {
	// PoiDestinationSheet
	sheetVisible: boolean
	operationId: string
	outbox: ComponentProps<typeof PoiDestinationSheet>['outbox']
	poi: ComponentProps<typeof PoiDestinationSheet>['poi']
	selfReading: ComponentProps<typeof PoiDestinationSheet>['selfReading']
	assignment: ComponentProps<typeof PoiDestinationSheet>['assignment']
	selfAssign: ComponentProps<typeof PoiDestinationSheet>['selfAssign']
	canUnassign: boolean
	canModifySelectedPoi: boolean
	onEditPoi: () => void
	onDeletePoi: () => void
	currentTrip: ComponentProps<typeof PoiDestinationSheet>['currentTrip']
	onNavigate: () => void
	onCloseSheet: () => void
	tourBuilder: ComponentProps<typeof PoiDestinationSheet>['tourBuilder']

	// « Ajouter un POI » and its form (MapScreen.PoiCreation.tsx).
	poiCreation: ReactNode

	// ToastHost
	toasts: ComponentProps<typeof ToastHost>['queue']
	onDismissToast: () => void
	onToastAction: (actionId: string) => void
	// A creation sheet covers the strip the toast uses.
	creationOpen: boolean

	// CreatePoiSheet (create-then-edit + tap-to-edit share this one sheet)
	createdOrEditingPoi: ComponentProps<typeof CreatePoiSheet>['poi']
	poiTypes: ComponentProps<typeof CreatePoiSheet>['poiTypes']
	onCloseCreatePoiSheet: () => void

	// DeletePoiConfirmSheet
	deletingPoi: ComponentProps<typeof DeletePoiConfirmSheet>['poi']
	deletePoiIsPending: boolean
	deletePoiFeedbackKey: string | null
	onConfirmDelete: () => void
	onCancelDelete: () => void

	// ZoneDetailsSheet
	zoneSheetVisible: boolean
	selectedZone: ComponentProps<typeof ZoneDetailsSheet>['zone']
	selectedZoneType: ComponentProps<typeof ZoneDetailsSheet>['zoneType']
	onCloseZoneSheet: () => void

	// AssetDetailSheet
	assetSheetVisible: boolean
	selectedAssetDetail: AssetDetail | null
	onCloseAssetSheet: () => void
}

// MapScreen's sheet stack (POI, type picker, creation flow, toasts, delete, Zone,
// Asset): presentational only, MapScreen resolves every value and handler it passes down.
export function MapScreenSheets({
	sheetVisible,
	operationId,
	outbox,
	poi,
	selfReading,
	assignment,
	selfAssign,
	canUnassign,
	canModifySelectedPoi,
	onEditPoi,
	onDeletePoi,
	currentTrip,
	onNavigate,
	onCloseSheet,
	tourBuilder,
	poiCreation,
	toasts,
	onDismissToast,
	onToastAction,
	creationOpen,
	createdOrEditingPoi,
	poiTypes,
	onCloseCreatePoiSheet,
	deletingPoi,
	deletePoiIsPending,
	deletePoiFeedbackKey,
	onConfirmDelete,
	onCancelDelete,
	zoneSheetVisible,
	selectedZone,
	selectedZoneType,
	onCloseZoneSheet,
	assetSheetVisible,
	selectedAssetDetail,
	onCloseAssetSheet,
}: Props) {
	return (
		<>
			<PoiDestinationSheet
				visible={sheetVisible}
				operationId={operationId}
				outbox={outbox}
				poi={poi}
				selfReading={selfReading}
				assignment={assignment}
				// non-null only when the caller could use the self-assign door
				selfAssign={selfAssign}
				canUnassign={canUnassign}
				canModify={canModifySelectedPoi}
				onEdit={onEditPoi}
				onDelete={onDeletePoi}
				currentTrip={currentTrip}
				onNavigate={onNavigate}
				onClose={onCloseSheet}
				tourBuilder={tourBuilder}
				footer={<BackToMessagesButton poiId={poi?.id ?? ''} />}
			/>
			{poiCreation}
			{/* The app's one transient-message surface, queued and self-dismissing
			    (lib/toast-queue.ts). The two hand-rolled pills elsewhere on this screen are
			    out of scope here but are exactly what it is shaped to absorb. */}
			<ToastHost
				queue={toasts}
				onDismiss={onDismissToast}
				onAction={onToastAction}
				bottom={MAP_TOAST_BOTTOM_PX}
				hidden={creationOpen}
			/>
			<CreatePoiSheet
				poi={createdOrEditingPoi}
				operationId={operationId}
				poiTypes={poiTypes}
				onClose={onCloseCreatePoiSheet}
			/>
			<DeletePoiConfirmSheet
				poi={deletingPoi}
				isPending={deletePoiIsPending}
				feedbackKey={deletePoiFeedbackKey}
				onConfirm={onConfirmDelete}
				onCancel={onCancelDelete}
			/>
			<ZoneDetailsSheet
				visible={zoneSheetVisible}
				zone={selectedZone}
				zoneType={selectedZoneType}
				onClose={onCloseZoneSheet}
			/>
			<AssetDetailSheet
				visible={assetSheetVisible}
				asset={selectedAssetDetail}
				selfReading={selfReading}
				onClose={onCloseAssetSheet}
			/>
		</>
	)
}
