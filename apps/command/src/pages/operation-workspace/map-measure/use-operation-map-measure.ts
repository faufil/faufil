import { type RefObject, useMemo } from 'react'
import type { MapRef } from 'react-map-gl/maplibre'

import type { AssetTypeRow } from '@/components/type-dialogs'

import type { PoiRow } from '../dialogs'
import type { AssetRow, AssetStatusRow, LivePosition } from '../operation-map-types'
import type { useMapContextMenus } from '../use-map-context-menus'
import { useOptionalOperationWorkspace } from '../workspace-context'
import { aimCandidates } from './measure-aim'
import { useMeasureEntries, useMeasureTab } from './measure-entries'
import { useAccessAreas } from './use-access-areas'
import { useBetweenAssets } from './use-between-assets'
import { useBetweenSources } from './use-between-sources'
import { useBetweenTable, useTableOpenState } from './use-between-table'
import { useCloseDrawSessions } from './use-close-draw-sessions'
import { useMapMeasureState, useMeasureRouteCall } from './use-map-measure'
import { useMeasureLookup } from './use-measure-lookup'
import { useMeasureMapHandlers } from './use-measure-map-handlers'

type Options = {
	operationId: string
	mapRef: RefObject<MapRef | null> // The phone's viseur reads the camera
	phone: boolean
	replayActive: boolean
	operationClosed: boolean
	isReadOnlyViewer: boolean
	drawFlat: boolean // The map is already laid flat for a drawing tool
	drawSessionOpen: boolean
	onDrawModeChange: (active: boolean) => void
	onDrawPerimeterModeChange: (active: boolean) => void
	setEditingZoneId: (id: string | null) => void
	contextMenus: ReturnType<typeof useMapContextMenus>
	positions: Record<string, LivePosition>
	assets: AssetRow[]
	pois: PoiRow[] | undefined
	// « Entre moyens », « Zone d'accès »: the Moyens shown, and the one hovered on the map or in a list.
	statuses: AssetStatusRow[]
	assetTypes: AssetTypeRow[]
	filteredOutAssetIds: ReadonlySet<string>
	hoveredAssetId?: string | null
	onHoverAsset?: (assetId: string | null) => void
}

// « Mesurer » as the Operation's map sees it: its Moyens and POI, the drawing tools it closes.
// On a phone the same state, with its own panel (phone/phone-measure-sheet.tsx): a measure
// survives crossing 768 px, both ways.
export function useOperationMapMeasure(options: Options) {
	const { operationId, drawSessionOpen, contextMenus, positions, assets, pois } = options
	const { phone, replayActive, operationClosed, isReadOnlyViewer } = options
	const hidden = replayActive || operationClosed || isReadOnlyViewer
	const workspace = useOptionalOperationWorkspace()
	const sheet = workspace?.phoneSheet
	const closeDrawSessions = useCloseDrawSessions(options)
	const lookup = useMeasureLookup(positions, assets, pois)
	const menuOpen = Object.values(contextMenus.menus).some(Boolean) // The five right-click menus
	const run = useMeasureRouteCall(operationId)
	const tableState = useTableOpenState()
	const measure = useMapMeasureState({
		...{ available: !!workspace && !hidden, drawSessionOpen, closeDrawSessions },
		...{ menuOpen: menuOpen || tableState.open, lookup, run },
		openState: sheet && { open: sheet.measureOpen, setOpen: sheet.setMeasureOpen },
		// On a phone the panel opens at its medium height.
		onOpen: phone ? () => sheet?.setSheetHeight('medium') : undefined,
	})
	const { tab, setTab, scope, setScope } = useMeasureTab(measure.active)
	const shown = measure.active && tab === 'between'
	const between = useBetweenAssets({
		...{ ...options, open: shown, sources: useBetweenSources(options), lookup, scope },
		onSelectAsset: workspace?.selectOnly,
	})
	const access = useAccessAreas({ ...options, open: measure.active && tab === 'access' })
	// The phone has no table: it stays open for the desktop, « Entre moyens » shows meanwhile.
	const tableOpen = tableState.open && !phone
	const table = useBetweenTable({ ...tableState, open: tableOpen, shown, between, menuOpen, run })
	const handlers = useMeasureMapHandlers({ measure, tab, between, access, phone })
	// The right-click (on a phone, long-press) and selection-bar entries.
	const entries = useMeasureEntries({ ...options, measure, setTab, between, access, setScope })
	if (sheet && phone) sheet.measureEntries.current = entries
	const { filteredOutAssetIds } = options
	const aimable = phone && measure.active
	const aim = useMemo(
		() => (aimable ? aimCandidates(positions, assets, pois, filteredOutAssetIds) : []),
		[aimable, positions, assets, pois, filteredOutAssetIds],
	)
	return {
		...measure,
		...{ tab, setTab, between, table, access, entries, ...handlers },
		...{ phone, mapRef: options.mapRef, aim },
		mapFlat: options.drawFlat || measure.active,
	}
}
