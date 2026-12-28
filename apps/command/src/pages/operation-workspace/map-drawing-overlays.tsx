import type { OperationPerimeter, ZoneGeometry } from '@faufil/domain'
import { useTranslation } from 'react-i18next'

import type { ZoneTypeRow } from '@/components/type-dialogs'

import { ConfirmCancelPopup } from './confirm-cancel-popup'
import { type MapDrawRefs, ZoneDrawControls } from './phone/phone-map-drawing'
import type { PendingDrag } from './use-pending-drag'
import { CreateZoneDialog } from './zone-dialogs'

// The map's drawing-mode overlays: the Zone-edit confirm/cancel popup, the
// Périmètre draw toolbar, the two drag confirm/cancel popups
// (Moyen/POI manual placement), and the Zone creation dialog itself. Grouped because
// they're all the map's "you're mid-action" surfaces — pulled out of `OperationMap`'s
// JSX return as a faithful relocation, no behavior change.
interface MapDrawingOverlaysProps {
	draw: MapDrawRefs // The phone's draw bar finishes the shape
	editingZoneId: string | null
	confirmZoneEdit: () => void
	cancelZoneEdit: () => void

	drawPerimeterActive: boolean
	perimeterDrawn: boolean
	perimeterSuggestion: OperationPerimeter | null
	useSuggestionForPerimeter: () => void
	savePerimeter: () => void
	updatePerimeterPending: boolean
	onDrawPerimeterModeChange: (active: boolean) => void

	assetDrag: { pending: PendingDrag | null; confirm: () => void; cancel: () => void }
	poiDrag: { pending: PendingDrag | null; confirm: () => void; cancel: () => void }

	operationId: string
	drawZoneTypeId: string | null
	zoneTypeById: Map<string, ZoneTypeRow>
	pendingZoneGeometry: ZoneGeometry | null
	setPendingZoneGeometry: (geometry: ZoneGeometry | null) => void
	onDrawZoneTypeIdChange: (zoneTypeId: string | null) => void
}

export function MapDrawingOverlays({
	draw,
	editingZoneId,
	confirmZoneEdit,
	cancelZoneEdit,
	drawPerimeterActive,
	perimeterDrawn,
	perimeterSuggestion,
	useSuggestionForPerimeter,
	savePerimeter,
	updatePerimeterPending,
	onDrawPerimeterModeChange,
	assetDrag,
	poiDrag,
	operationId,
	drawZoneTypeId,
	zoneTypeById,
	pendingZoneGeometry,
	setPendingZoneGeometry,
	onDrawZoneTypeIdChange,
}: MapDrawingOverlaysProps) {
	const { t } = useTranslation()

	return (
		<>
			<ZoneDrawControls {...{ editingZoneId, confirmZoneEdit, cancelZoneEdit, draw }} />

			{drawPerimeterActive && (
				<div className="absolute bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-lg bg-popover p-1 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10">
					<span className="flex items-center gap-1.5 px-2 py-1 text-muted-foreground">
						{t('workspace.parametres.perimeterTitle')}{' '}
						{perimeterDrawn
							? t('workspace.parametres.perimeterDrawAdjust')
							: t('workspace.parametres.perimeterDrawInstructions')}
					</span>
					{perimeterSuggestion && (
						<button
							type="button"
							className="rounded-md px-2 py-1 hover:bg-accent"
							onClick={useSuggestionForPerimeter}
						>
							{t('workspace.parametres.perimeterUseSuggestion')}
						</button>
					)}
					<button
						type="button"
						className="rounded-md bg-primary px-2 py-1 text-primary-foreground hover:opacity-90 disabled:opacity-50"
						disabled={!perimeterDrawn || updatePerimeterPending}
						onClick={savePerimeter}
					>
						{t('workspace.parametres.perimeterSave')}
					</button>
					<button
						type="button"
						className="rounded-md px-2 py-1 hover:bg-accent"
						onClick={() => onDrawPerimeterModeChange(false)}
					>
						{t('common.cancel')}
					</button>
				</div>
			)}

			{assetDrag.pending && (
				// `left`/`top` come from map.project() — container-relative pixels, hence
				// `absolute` here rather than the `fixed`+viewport-coordinates the other
				// popups above use (those come from raw mouse click events instead).
				<ConfirmCancelPopup
					className="-translate-x-1/2 -translate-y-[140%]"
					style={{ left: assetDrag.pending.x, top: assetDrag.pending.y }}
					onConfirm={assetDrag.confirm}
					onCancel={assetDrag.cancel}
					onClick={(event) => event.stopPropagation()}
				/>
			)}

			{poiDrag.pending && (
				<ConfirmCancelPopup
					className="-translate-x-1/2 -translate-y-[140%]"
					style={{ left: poiDrag.pending.x, top: poiDrag.pending.y }}
					onConfirm={poiDrag.confirm}
					onCancel={poiDrag.cancel}
					onClick={(event) => event.stopPropagation()}
				/>
			)}

			<CreateZoneDialog
				operationId={operationId}
				zoneTypeId={drawZoneTypeId}
				zoneTypeName={drawZoneTypeId ? zoneTypeById.get(drawZoneTypeId)?.name : undefined}
				defaultKind={drawZoneTypeId ? zoneTypeById.get(drawZoneTypeId)?.defaultKind : undefined}
				draftGeometry={pendingZoneGeometry}
				onOpenChange={(open) => {
					if (open) return
					setPendingZoneGeometry(null)
					onDrawZoneTypeIdChange(null)
				}}
				onCreated={() => {
					setPendingZoneGeometry(null)
					onDrawZoneTypeIdChange(null)
				}}
			/>
		</>
	)
}
