import type { OperationPerimeter } from '@faufil/domain'
import type { ReactNode } from 'react'

import type { AssetTypeRow, PoiTypeRow, ZoneTypeRow } from '@/components/type-dialogs'
import type { ReplayMapState } from '@/lib/replay-track'

import type { PoiRow } from './dialogs'
import type { MessageIdentity, ThreadTarget } from './messages-panel-helpers'
import type { AssetRow, AssetStatusRow } from './operation-map-types'
import type { LocateTarget } from './use-map-locate'
import type { ZoneRow } from './zone-dialogs'

// OperationMap's prop contract, split out of operation-map.tsx so the component body
// doesn't share a file with ~90 lines of type declarations it reads once, in its parameters.
export interface OperationMapProps {
	operationId: string
	// Owning Organization a Moyen created from the blank-map menu is scoped to; null on a
	// read-only Operation (no owning Organization), where canManage is already false.
	organizationId: string | null
	assets: AssetRow[]
	statuses: AssetStatusRow[]
	assetTypes: AssetTypeRow[]
	poiTypes: PoiTypeRow[]
	zoneTypes: ZoneTypeRow[]
	selectedAssetIds: Set<string>
	onToggleSelect: (assetId: string) => void
	// Maj + glisser on the map adds the Moyens in the box.
	onAddToSelection?: (assetIds: readonly string[]) => void
	centeredAssetId: string | null
	canManage: boolean
	// A closed Operation refuses manual positions: no Moyen dragged or created here.
	operationClosed: boolean
	// An Observateur sees no write affordance on the map
	// either (blank-map "Créer un moyen/POI ici" has no `canManage` gate of its own).
	isReadOnlyViewer: boolean
	// Toggled by the POI panel's "Zone" button — see terra-draw wiring below.
	drawModeActive: boolean
	onDrawModeChange: (active: boolean) => void
	// Which Zone Type entry the user clicked in the panel to start drawing
	// — determines the eventual zone's zoneTypeId and preselects the
	// creation dialog's title/scope, cleared once that dialog closes.
	drawZoneTypeId: string | null
	onDrawZoneTypeIdChange: (zoneTypeId: string | null) => void
	// The Opération's own declared Périmètre (null if none
	// set yet), and the draw-mode toggled from Réglages' "Définir sur la carte"
	// (workspace-context.tsx's `startPerimeterDraw`) — same terra-draw instance
	// and mutual-exclusion-with-Zone-drawing convention as drawModeActive above.
	perimeter: OperationPerimeter | null
	drawPerimeterActive: boolean
	onDrawPerimeterModeChange: (active: boolean) => void
	// Which Asset the Équipes panel's debug-positions dialog is
	// currently open for (null when closed) — mirrored up so this sibling
	// component can draw that Asset's raw per-user position lines alongside
	// the dialog's own list, distinct from the computed-position trail.
	debugPositionsAssetId: string | null
	// URL-persisted camera position — undefined means "no search params yet",
	// falls back to DEFAULT_MAP_CENTER/zoom 10 rather than forcing a value here.
	initialCenter: { lat: number; lon: number } | undefined
	initialZoom: number | undefined
	onViewStateChange: (state: { lat: number; lon: number; zoom: number }) => void
	onDeletePoi: (poi: PoiRow) => void
	onAssignPoi: (poi: PoiRow) => void
	onEditPoi: (poi: PoiRow) => void
	onEditAsset: (asset: AssetRow) => void
	onDeleteAsset: (asset: AssetRow) => void
	onDeleteAssets: (assetIds: string[]) => void
	onDeleteZone: (zone: ZoneRow) => void
	// Separate from onAssignPoiToAsset (rather than called with a 1-element array) so the
	// parent can tell apart "assign this one unselected Moyen" (never clears the
	// selection) from "assign the selection" (clears it after) even when the
	// selection happens to contain exactly one Moyen.
	onAssignPoiToAsset: (assetIds: string[]) => void
	onAssignPoiToSelection: (assetIds: string[]) => void
	// Fired after the POI menu's "Aller ici" dispatches the current selection to the
	// right-clicked POI directly (no intermediate dialog, unlike onAssignPoiToSelection
	// above) — same "clear the selection once the grouped action completes" convention.
	onClearSelection: () => void
	hoveredAssetId?: string | null
	// Moyens the Coordination panel's filter rules out (faded on the map).
	filteredOutAssetIds?: ReadonlySet<string>
	onHoverAsset?: (assetId: string | null) => void
	// The caller's own Message identity and the handoff to open the Messages
	// panel on a fil, as the Équipes panel does (workspace-context.tsx's `openMessageThread`).
	myMessageIdentity: MessageIdentity | null
	onOpenMessageThread: (target: ThreadTarget) => void
	// Rejeu. Non-null = read-only map at instant T, live frozen.
	replay?: ReplayMapState | null
	// The Rejeu tab, live included: no search (« En direct » takes its place), no « Mesurer ».
	replayTab?: boolean
	// The POI panel's priorisation and "Localiser" need the camera's
	// bounds and a fly-to target only this map can act on. See `mapBounds` in workspace-context.
	onMapBoundsChange: (view: import('./view-center').MapView) => void
	locateTarget: LocateTarget | null
	// Set on the Routage tab: the Tournées, drawn in place of the Dépêche routes.
	routingLayer?: ReactNode
	// Px of the map hidden by the phone panel; camera moves center above it.
	bottomInset?: number
}
