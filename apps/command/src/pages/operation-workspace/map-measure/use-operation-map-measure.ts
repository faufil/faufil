import { useState } from 'react'

import type { AssetTypeRow } from '@/components/type-dialogs'

import type { PoiRow } from '../dialogs'
import type { AssetRow, AssetStatusRow, LivePosition } from '../operation-map-types'
import type { useMapContextMenus } from '../use-map-context-menus'
import { useOptionalOperationWorkspace } from '../workspace-context'
import type { MeasureTab } from './measure-tab'
import { useBetweenAssets } from './use-between-assets'
import { useBetweenSources } from './use-between-sources'
import { useBetweenTable, useTableOpenState } from './use-between-table'
import { useCloseDrawSessions } from './use-close-draw-sessions'
import { useMapMeasureState, useMeasureRouteCall } from './use-map-measure'
import { useMeasureLookup } from './use-measure-lookup'
import { useMeasureMapHandlers } from './use-measure-map-handlers'

type Options = {
	operationId: string
	phone: boolean
	replayActive: boolean
	operationClosed: boolean
	isReadOnlyViewer: boolean
	// The map is already laid flat for a drawing tool.
	drawFlat: boolean
	drawSessionOpen: boolean
	onDrawModeChange: (active: boolean) => void
	onDrawPerimeterModeChange: (active: boolean) => void
	setEditingZoneId: (id: string | null) => void
	contextMenus: ReturnType<typeof useMapContextMenus>
	positions: Record<string, LivePosition>
	assets: AssetRow[]
	pois: PoiRow[] | undefined
	// « Entre moyens »: the Moyens shown, and the one hovered on the map or in a list.
	statuses: AssetStatusRow[]
	assetTypes: AssetTypeRow[]
	filteredOutAssetIds: ReadonlySet<string>
	hoveredAssetId?: string | null
	onHoverAsset?: (assetId: string | null) => void
}

// « Mesurer » as the Operation's map sees it: where its Moyens and POI are, the
// drawing tools it closes, and whether it is offered at all.
export function useOperationMapMeasure(options: Options) {
	const { operationId, drawSessionOpen, contextMenus, positions, assets, pois } = options
	const { phone, replayActive, operationClosed, isReadOnlyViewer } = options
	const hidden = phone || replayActive || operationClosed || isReadOnlyViewer
	const workspace = useOptionalOperationWorkspace()
	const closeDrawSessions = useCloseDrawSessions(options)

	const lookup = useMeasureLookup(positions, assets, pois)
	const { menus } = contextMenus
	const menuOpen = !!(menus.poi || menus.asset || menus.group || menus.zone || menus.map)
	const run = useMeasureRouteCall(operationId)
	const tableState = useTableOpenState()
	const measure = useMapMeasureState({
		...{ available: !!workspace && !hidden, drawSessionOpen, closeDrawSessions },
		...{ menuOpen: menuOpen || tableState.open, lookup, run },
	})
	const [tab, setTab] = useState<MeasureTab>('distance')
	const shown = measure.active && tab === 'between'
	const between = useBetweenAssets({
		...{ ...options, open: shown, sources: useBetweenSources(options), lookup },
		onSelectAsset: workspace?.selectOnly,
	})
	const table = useBetweenTable({ ...tableState, shown, between, menuOpen, run })
	return {
		...measure,
		...{ tab, setTab, between, table, ...useMeasureMapHandlers(measure, tab, between) },
		mapFlat: options.drawFlat || measure.active,
	}
}
