import type { LayerFeatureGeometry } from '@faufil/domain'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type RefObject, useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import type { TerraDraw, TerraDrawModeUndoRedo } from 'terra-draw'

import { drawDestinationLayerId } from '@/lib/layer-tree/draw-destination'
import { polygonAreaHectares, validateDrawnGeometry } from '@/lib/layer-tree/draw-geometry'
import { LAYER_PALETTE } from '@/lib/layer-tree/palette'
import { useTRPC } from '@/lib/trpc'

import { LAYER_DRAW_MODE_BY_TOOL, isLayerDrawMode } from './layer-draw-modes'
import { useLayerLinks } from './layers-panel/linked/use-layer-links'
import { useEscapeToDismiss } from './use-escape-to-dismiss'
import type { useLayerWorkspace } from './use-layer-workspace'

// Drawing an Objet de calque and editing its shape on the
// map. It borrows the TerraDraw instance of the Zones (use-zone-drawing.ts, one
// canvas, one instance) and only ever runs while no Zone or Périmètre session
// is open.
interface UseLayerDrawingParams {
	terraDrawRef: RefObject<TerraDraw | null>
	modeUndoRef: RefObject<TerraDrawModeUndoRedo>
	mapLoaded: boolean
	hoistTerraDrawLayers: () => void
	operationId: string
	layerWorkspace: ReturnType<typeof useLayerWorkspace> | undefined
	// A Zone draw/edit or a Périmètre draw is open.
	zoneSessionOpen: boolean
}

export interface DrawStatus {
	vertices: number
	areaHectares: number | null
}

type Position = [number, number]

function toPositions(coordinates: number[][]): Position[] {
	return coordinates.map(([lng, lat]) => [lng as number, lat as number])
}

function destinationOf(
	tree: Parameters<typeof drawDestinationLayerId>[0] | undefined,
	ws: ReturnType<typeof useLayerWorkspace> | undefined,
	linked: Parameters<typeof drawDestinationLayerId>[3],
): string | null {
	if (!tree) return null
	return drawDestinationLayerId(
		tree,
		ws?.drawLayerId ?? null,
		ws?.selectedLayerItemId ?? null,
		linked,
	)
}

function modeFor(geometry: LayerFeatureGeometry): string {
	return LAYER_DRAW_MODE_BY_TOOL[geometry.type]
}

export function useLayerDrawing({
	terraDrawRef,
	modeUndoRef,
	mapLoaded,
	hoistTerraDrawLayers,
	operationId,
	layerWorkspace,
	zoneSessionOpen,
}: UseLayerDrawingParams) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const treeKey = trpc.layer.tree.queryKey({ operationId })
	const { data: tree } = useQuery(trpc.layer.tree.queryOptions({ operationId }))
	const linkedLayers = useLayerLinks(operationId)
	const createLayer = useMutation(trpc.layer.create.mutationOptions())
	const createFeature = useMutation(trpc.layer.createFeature.mutationOptions())
	const updateFeature = useMutation(trpc.layer.updateFeature.mutationOptions())

	const drawTool = layerWorkspace?.drawTool ?? null
	const editingShapeId = layerWorkspace?.editingShapeId ?? null
	const setDrawTool = layerWorkspace?.setDrawTool
	const setEditingShapeId = layerWorkspace?.setEditingShapeId
	const selectLayerItem = layerWorkspace?.selectLayerItem

	const [status, setStatus] = useState<DrawStatus | null>(null)

	// The finish listener is registered once per TerraDraw: it reads the current
	// values through this ref instead of the ones captured at registration.
	const latest = useRef({ tree, linkedLayers, drawTool, layerWorkspace, t })
	latest.current = { tree, linkedLayers, drawTool, layerWorkspace, t }

	// A Zone or Périmètre session takes the canvas: the layer session steps aside.
	useEffect(() => {
		if (!zoneSessionOpen) return
		setDrawTool?.(null)
		setEditingShapeId?.(null)
	}, [zoneSessionOpen, setDrawTool, setEditingShapeId])

	const removeLayerFeatures = useCallback((draw: TerraDraw) => {
		const stale = draw
			.getSnapshot()
			.filter((feature) => isLayerDrawMode(feature.properties.mode as string | undefined))
			.map((feature) => feature.id as string)
		if (stale.length > 0) draw.removeFeatures(stale)
	}, [])

	// A second shape finished while the first is still being saved must not create
	// a second Objet (or a second « Sans titre » Calque).
	const creating = useRef(false)
	const deleteLayer = useMutation(trpc.layer.delete.mutationOptions())

	const create = useCallback(
		async (geometry: LayerFeatureGeometry) => {
			if (creating.current) return false
			const {
				tree: currentTree,
				linkedLayers: linked,
				layerWorkspace: ws,
				t: translate,
			} = latest.current
			const check = validateDrawnGeometry(geometry)
			if (!check.ok) {
				toast.error(translate('workspace.layerDraw.selfIntersecting'))
				return false
			}
			creating.current = true
			let createdLayerId: string | null = null
			try {
				let layerId = destinationOf(currentTree, ws, linked)
				if (!layerId) {
					const layer = await createLayer.mutateAsync({
						operationId,
						name: translate('workspace.layerDraw.untitledLayer'),
						// Violet like the mockups, never the default blue of the routes.
						color: LAYER_PALETTE[0].value,
					})
					layerId = layer.id
					createdLayerId = layer.id
				}
				const feature = await createFeature.mutateAsync({
					layerId,
					geometry,
					name: translate(`workspace.layerDraw.defaultName.${geometry.type}`),
				})
				await queryClient.invalidateQueries({ queryKey: treeKey })
				selectLayerItem?.(feature.id)
				return true
			} catch {
				toast.error(translate('workspace.layersPanel.errors.generic'))
				// Do not leave an empty « Sans titre » Calque behind a failed first stroke.
				if (createdLayerId) deleteLayer.mutate({ id: createdLayerId })
				return false
			} finally {
				creating.current = false
			}
		},
		[createLayer, createFeature, deleteLayer, operationId, queryClient, treeKey, selectLayerItem],
	)

	// Drawing session of the chosen tool.
	// biome-ignore lint/correctness/useExhaustiveDependencies: restarts only when the tool changes
	useEffect(() => {
		const draw = terraDrawRef.current
		if (!mapLoaded || !draw || !drawTool || zoneSessionOpen) return
		draw.start()
		draw.setMode(LAYER_DRAW_MODE_BY_TOOL[drawTool])
		modeUndoRef.current.clearHistory()
		setStatus({ vertices: 0, areaHectares: null })
		const raf = requestAnimationFrame(hoistTerraDrawLayers)

		const onFinish = (id: string | number, context: { action: string; mode: string }) => {
			if (context.action !== 'draw' || !isLayerDrawMode(context.mode)) return
			const feature = draw.getSnapshotFeature(id)
			if (!feature) return
			const geometry = feature.geometry as LayerFeatureGeometry
			// The drawn copy is only a sketch: the Objet is the server's row.
			draw.removeFeatures([id])
			void create(geometry).then((created) => {
				if (created) setDrawTool?.(null)
			})
		}
		// `change` fires on every pointer move: only a new count or area re-renders.
		const publish = (next: DrawStatus) =>
			setStatus((current) =>
				current?.vertices === next.vertices && current.areaHectares === next.areaHectares
					? current
					: next,
			)
		const onChange = () => {
			const mode = LAYER_DRAW_MODE_BY_TOOL[drawTool]
			const sketch = draw
				.getSnapshot()
				.find((feature) => feature.properties.mode === mode && feature.geometry.type === drawTool)
			if (!sketch) return publish({ vertices: 0, areaHectares: null })
			if (sketch.geometry.type === 'Polygon') {
				// Ring = placed vertices, the moving cursor, and the closing point.
				const placed = toPositions(sketch.geometry.coordinates[0] ?? []).slice(0, -2)
				publish({
					vertices: placed.length,
					areaHectares: placed.length >= 3 ? polygonAreaHectares(placed) : null,
				})
			} else if (sketch.geometry.type === 'LineString') {
				publish({
					vertices: Math.max(0, sketch.geometry.coordinates.length - 1),
					areaHectares: null,
				})
			}
		}
		draw.on('finish', onFinish)
		draw.on('change', onChange)
		return () => {
			cancelAnimationFrame(raf)
			draw.off('finish', onFinish)
			draw.off('change', onChange)
			removeLayerFeatures(draw)
			if (!zoneSessionOpen && !latest.current.layerWorkspace?.editingShapeId) draw.stop()
			setStatus(null)
		}
	}, [drawTool, mapLoaded])

	// Shape editing: the Objet's geometry goes into terra-draw's select mode
	// (under the Objet's own id), and Enregistrer writes it back.
	// biome-ignore lint/correctness/useExhaustiveDependencies: loads the geometry once per session, not on every tree refetch
	useEffect(() => {
		const draw = terraDrawRef.current
		if (!mapLoaded || !draw || !editingShapeId || zoneSessionOpen) return
		const feature = latest.current.tree?.features.find(
			(candidate) => candidate.id === editingShapeId,
		)
		if (!feature) return
		const geometry = feature.geometry as LayerFeatureGeometry
		draw.start()
		draw.addFeatures([
			{
				type: 'Feature',
				id: editingShapeId,
				geometry,
				properties: { mode: modeFor(geometry) },
			},
		])
		draw.setMode('select')
		draw.selectFeature(editingShapeId)
		const raf = requestAnimationFrame(hoistTerraDrawLayers)
		return () => {
			cancelAnimationFrame(raf)
			if (draw.hasFeature(editingShapeId)) draw.removeFeatures([editingShapeId])
			if (!zoneSessionOpen && !latest.current.drawTool) draw.stop()
		}
	}, [editingShapeId, mapLoaded])

	// The shape edit ends with its sheet: back to the tree, another selection, or
	// the Objet deleted or converted (here or by someone else).
	useEffect(() => {
		if (!editingShapeId) return
		const stillThere = tree?.features.some((feature) => feature.id === editingShapeId)
		const stillOpen = layerWorkspace?.selectedLayerItemId === editingShapeId
		if (tree && (!stillThere || !stillOpen)) setEditingShapeId?.(null)
	}, [tree, editingShapeId, layerWorkspace?.selectedLayerItemId, setEditingShapeId])

	const saveShapeEdit = useCallback(() => {
		const draw = terraDrawRef.current
		if (!draw || !editingShapeId) return
		const feature = draw.getSnapshotFeature(editingShapeId)
		if (!feature) return
		const geometry = feature.geometry as LayerFeatureGeometry
		const check = validateDrawnGeometry(geometry)
		if (!check.ok) {
			toast.error(t('workspace.layerDraw.selfIntersecting'))
			return
		}
		updateFeature.mutate(
			{ id: editingShapeId, geometry },
			{
				onSuccess: () => {
					setEditingShapeId?.(null)
				},
				onError: () => toast.error(t('workspace.layersPanel.errors.generic')),
				onSettled: () => queryClient.invalidateQueries({ queryKey: treeKey }),
			},
		)
	}, [terraDrawRef, editingShapeId, updateFeature, queryClient, treeKey, setEditingShapeId, t])

	const cancelShapeEdit = useCallback(() => setEditingShapeId?.(null), [setEditingShapeId])
	const cancelDrawing = useCallback(() => setDrawTool?.(null), [setDrawTool])

	const undoVertex = useCallback(() => {
		terraDrawRef.current?.undo()
	}, [terraDrawRef])

	// Échap abandons the tool or the shape edit, wherever the focus is.
	useEscapeToDismiss(!!(drawTool || editingShapeId), () => {
		setDrawTool?.(null)
		setEditingShapeId?.(null)
	})

	return {
		layerSessionOpen: drawTool !== null || editingShapeId !== null,
		status,
		savingShape: updateFeature.isPending,
		saveShapeEdit,
		cancelShapeEdit,
		cancelDrawing,
		undoVertex,
	}
}
