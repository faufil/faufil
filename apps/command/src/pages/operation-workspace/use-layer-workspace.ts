import { useCallback, useEffect, useState } from 'react'

import type { LayerStylePreview } from '@/lib/layer-tree/calque-focus'
import {
	type LayerVisibilityOverrides,
	cleanLayerVisibilityOverrides,
	loadLayerVisibilityOverrides,
	persistLayerVisibilityOverrides,
	toggleLocalVisibility,
} from '@/lib/layer-tree/visibility'
import {
	type SourceOpacityById,
	cleanSourceOpacity,
	loadSourceOpacity,
	persistSourceOpacity,
} from '@/lib/source-opacity'

import { useImagePlacement } from './use-image-placement'

// What the Calques tab and the map share (visibility choices persisted
// per user and Operation, the Objet/Calque pointed at), so both read one state.
export interface LayerFocusTarget {
	kind: 'layer' | 'feature'
	id: string
}

// The drawing tool picked on the map toolbar.
export type LayerDrawTool = 'Point' | 'LineString' | 'Polygon'

export function useLayerWorkspace(operationId: string, userId: string | undefined) {
	const [overrides, setOverrides] = useState<LayerVisibilityOverrides>({})
	// Opacity picked for a raster Source on this workstation.
	const [sourceOpacity, setSourceOpacityState] = useState<SourceOpacityById>({})
	// The panel asks the map to frame a row; a fresh object re-frames the same one.
	const [frameTarget, setFrameTarget] = useState<LayerFocusTarget | null>(null)
	// The highlighted row/object: set by a click on either side.
	const [selectedId, setSelectedId] = useState<string | null>(null)
	// Calques tab open (drawing toolbar), tool, Calque drawn into (null =
	// selected one, or a new « Sans titre »), Objet whose shape is edited.
	const [calquesTabOpen, setCalquesTabOpen] = useState(false)
	// The map's Calques button folds the tab's panel away while the tab is open.
	const [calquesPanelCollapsed, setCalquesPanelCollapsed] = useState(false)
	const [drawTool, setDrawTool] = useState<LayerDrawTool | null>(null)
	const [drawLayerId, setDrawLayerId] = useState<string | null>(null)
	const [editingShapeId, setEditingShapeId] = useState<string | null>(null)
	// The style typed in a Calque's settings, on this map only.
	const [stylePreview, setStylePreview] = useState<LayerStylePreview | null>(null)
	const imagePlacement = useImagePlacement() // The Image calée being placed.

	useEffect(() => {
		if (!userId) return
		setOverrides(loadLayerVisibilityOverrides(window.localStorage, userId, operationId))
		setSourceOpacityState(loadSourceOpacity(window.localStorage, userId, operationId))
	}, [userId, operationId])

	const update = useCallback(
		(change: (current: LayerVisibilityOverrides) => LayerVisibilityOverrides) => {
			setOverrides((current) => {
				const next = change(current)
				if (next !== current && userId) {
					persistLayerVisibilityOverrides(window.localStorage, userId, operationId, next)
				}
				return next
			})
		},
		[userId, operationId],
	)

	const updateOpacity = useCallback(
		(change: (current: SourceOpacityById) => SourceOpacityById) => {
			setSourceOpacityState((current) => {
				const next = change(current)
				if (next !== current && userId) {
					persistSourceOpacity(window.localStorage, userId, operationId, next)
				}
				return next
			})
		},
		[userId, operationId],
	)

	return {
		visibilityOverrides: overrides,
		sourceOpacity,
		setSourceOpacity: useCallback(
			(id: string, opacity: number) => updateOpacity((current) => ({ ...current, [id]: opacity })),
			[updateOpacity],
		),
		toggleLocalVisibility: useCallback(
			(id: string, defaultVisible: boolean) =>
				update((current) => toggleLocalVisibility(current, id, defaultVisible)),
			[update],
		),
		// « Revenir à l'affichage par défaut »: forget every local choice.
		resetLocalVisibility: useCallback(() => update(() => ({})), [update]),
		forgetUnknownRows: useCallback(
			(knownIds: ReadonlySet<string>) => {
				update((current) => cleanLayerVisibilityOverrides(current, knownIds))
				updateOpacity((current) => cleanSourceOpacity(current, knownIds))
			},
			[update, updateOpacity],
		),
		frameTarget,
		frameLayerItem: useCallback((target: LayerFocusTarget) => setFrameTarget({ ...target }), []),
		selectedLayerItemId: selectedId,
		selectLayerItem: setSelectedId,
		calquesTabOpen,
		setCalquesTabOpen,
		calquesPanelCollapsed,
		setCalquesPanelCollapsed,
		drawTool,
		setDrawTool,
		drawLayerId,
		setDrawLayerId,
		editingShapeId,
		setEditingShapeId,
		stylePreview,
		setStylePreview,
		imagePlacement,
	}
}
