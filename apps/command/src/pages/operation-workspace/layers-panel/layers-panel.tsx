import type { SuggestionPerimeter } from '@/lib/layer-catalog/search'
import { DndContext, DragOverlay, pointerWithin } from '@dnd-kit/core'
import { useQuery } from '@tanstack/react-query'
import { Layers } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AddMapLayerDialog } from '@/components/map-layer-dialogs'
import { type MoveSubject, planKeyboardMove, planMove } from '@/lib/layer-tree/move'
import { rowName } from '@/lib/layer-tree/row-name'
import { type LayerRow, buildLayerRows } from '@/lib/layer-tree/tree'
import { defaultVisibleOfItem, isShownHere, layerCheckState } from '@/lib/layer-tree/visibility'
import { useTRPC } from '@/lib/trpc'

import { PhoneLayerRow } from '../phone/phone-layer-row'
import { usePhoneMap } from '../phone/use-phone-map'
import type { LayerDrawTool, useLayerWorkspace } from '../use-layer-workspace'
import { ImagePlacementPanel } from './image-placement-panel'
import { LayerImportWizard } from './import/layer-import-wizard'
import type { ImportPreset } from './import/use-import-preset'
import { type LayerDialogRequest, LayerDialogs } from './layer-dialogs'
import { LayerExportDialog, type LayerExportRequest } from './layer-export-dialog'
import { LayerRowView, type RowAction } from './layer-row'
import { DRAW_ACTION_TOOL } from './layer-row-menu'
import { LayerSettings, type LayerSettingsValues } from './layer-settings'
import { LayersPanelHeader } from './layers-panel-header'
import {
	EmptyState,
	LoadError,
	type SourceDialogRequest,
	SourceDialogs,
} from './layers-panel-parts'
import type { WireLayerLink } from './linked/use-layer-links'
import { RowConvertDialog } from './row-convert-dialog'
import { useImagePlacementStart } from './use-image-placement-start'
import { useLayerExpansion } from './use-layer-expansion'
import { useLayerMutations } from './use-layer-mutations'
import { useTreeDrag } from './use-tree-drag'

interface LayersPanelProps {
	operationId: string
	// Admin or Éditeur of the Operation; everyone else sees the tree read-only.
	canEdit: boolean
	isOperationAdmin: boolean
	perimeter: SuggestionPerimeter | null | undefined
	poiTypes: { id: string; name: string }[]
	zoneTypes: { id: string; name: string }[]
	layerWorkspace: ReturnType<typeof useLayerWorkspace>
	// The Calques liés and their state, by Calque id.
	linksByLayerId?: ReadonlyMap<string, WireLayerLink>
	// Frames the POI or Zone an Objet was converted into.
	onLocate: (kind: 'poi' | 'zone', id: string) => void
}

// The « Calques » tab: the Operation's layer tree with its
// eye, drag and drop, row menu and settings. Reads `layer.tree` (kept fresh by
// the `layer.changed` realtime event); every write goes through `layer.*`.
export function LayersPanel({
	operationId,
	canEdit,
	isOperationAdmin,
	perimeter,
	poiTypes,
	zoneTypes,
	layerWorkspace,
	linksByLayerId,
	onLocate,
}: LayersPanelProps) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { data: tree, isError, refetch } = useQuery(trpc.layer.tree.queryOptions({ operationId }))
	const mutations = useLayerMutations(operationId)
	const {
		visibilityOverrides,
		toggleLocalVisibility,
		sourceOpacity,
		setSourceOpacity,
		resetLocalVisibility,
		forgetUnknownRows,
		frameLayerItem,
		selectedLayerItemId,
		selectLayerItem,
		setDrawTool,
		setDrawLayerId,
		imagePlacement,
	} = layerWorkspace
	const startPlacement = useImagePlacementStart(imagePlacement)
	const phone = usePhoneMap()

	const [query, setQuery] = useState('')
	const { expandedIds, expand, toggleExpand } = useLayerExpansion(tree, selectedLayerItemId)
	const [settingsLayerId, setSettingsLayerId] = useState<string | null>(null)
	const [dialog, setDialog] = useState<LayerDialogRequest | null>(null)
	const [catalogOpen, setCatalogOpen] = useState(false)
	// The import wizard is open while it has a preset (a catalog pick).
	const [importPreset, setImportPreset] = useState<ImportPreset | null>(null)
	function openImport(preset: ImportPreset) {
		setCatalogOpen(false)
		setImportPreset(preset)
	}
	// A tile Source edited or deleted (Admin), formerly in the settings.
	const [sourceDialog, setSourceDialog] = useState<SourceDialogRequest>()
	const [convertRow, setConvertRow] = useState<LayerRow | null>(null)
	const [exportRequest, setExportRequest] = useState<LayerExportRequest | null>(null)
	const drag = useTreeDrag(expand, (dragged, placement) => {
		if (tree) applyMove(planMove(tree, subjectOf(dragged), placement))
	})

	// A local choice about a row that no longer exists is dropped.
	useEffect(() => {
		if (!tree) return
		forgetUnknownRows(
			new Set([
				...tree.layers.map((l) => l.id),
				...tree.features.map((f) => f.id),
				...tree.sources.map((s) => s.id),
			]),
		)
	}, [tree, forgetUnknownRows])

	const rows = useMemo(
		() => (tree ? buildLayerRows(tree, { expandedIds, query }) : []),
		[tree, expandedIds, query],
	)

	function defaultVisibleOf(row: LayerRow): boolean {
		return tree ? defaultVisibleOfItem(tree, row.id) : true
	}

	// The box: show or hide on my map only (children's own boxes untouched).
	function toggleBox(row: LayerRow) {
		toggleLocalVisibility(row.id, defaultVisibleOf(row))
	}

	// The eye: what every user sees on arrival (Admin and Éditeur, Calque or Source).
	function toggleDefault(row: LayerRow) {
		const defaultVisible = !defaultVisibleOf(row)
		if (row.kind === 'layer') mutations.update.mutate({ id: row.id, defaultVisible })
		else if (row.kind === 'source') mutations.updateSource.mutate({ id: row.id, defaultVisible })
	}

	function selectRow(row: LayerRow) {
		selectLayerItem(row.id)
		if (row.kind !== 'source') frameLayerItem({ kind: row.kind, id: row.id })
	}

	function subjectOf(row: LayerRow): MoveSubject {
		return { kind: row.kind, id: row.id }
	}

	function handleAction(row: LayerRow, action: RowAction) {
		const name = rowName(row)
		if (row.kind === 'source' && (action === 'editSource' || action === 'delete')) {
			setSourceDialog({ type: action === 'delete' ? 'delete' : 'edit', id: row.id })
			return
		}
		switch (action) {
			case 'drawPoint':
			case 'drawLine':
			case 'drawPolygon':
				// The Calque becomes the destination, and the selected row.
				setDrawLayerId(row.id)
				selectLayerItem(row.id)
				setDrawTool(DRAW_ACTION_TOOL[action])
				break
			case 'convert':
				setConvertRow(row)
				break
			case 'rename':
			case 'delete':
				if (row.kind !== 'source') setDialog({ type: action, kind: row.kind, id: row.id, name })
				break
			case 'settings':
				setSettingsLayerId(row.id)
				break
			case 'placeImage':
				startPlacement.fromRow(row)
				break
			case 'moveTo':
				setDialog({ type: 'move', subject: subjectOf(row), name })
				break
			case 'export':
				setExportRequest({ id: row.id, name })
				break
			case 'newSublayer':
				mutations.create.mutate(
					{ operationId, parentLayerId: row.id, name: t('workspace.layersPanel.newSublayerName') },
					{ onSuccess: () => expand(row.id) },
				)
				break
		}
	}

	// « Ajouter > Dessiner »: into the selected Calque, else a new « Sans titre ».
	function drawFromAddMenu(tool: LayerDrawTool) {
		setDrawLayerId(null)
		setDrawTool(tool)
	}

	function applyMove(plan: ReturnType<typeof planMove>) {
		if (plan) mutations.move.mutate(plan)
	}

	function handleKeyboardMove(row: LayerRow, direction: 'up' | 'down') {
		if (tree) applyMove(planKeyboardMove(tree, subjectOf(row), direction))
	}

	function handleSaveSettings(layerId: string, values: LayerSettingsValues) {
		mutations.update.mutate(
			{ id: layerId, ...values },
			{ onSuccess: () => setSettingsLayerId(null) },
		)
	}

	function closeDialog() {
		setDialog(null)
	}

	function handleRename(target: { kind: 'layer' | 'feature'; id: string }, name: string) {
		const done = { onSuccess: closeDialog }
		const mutation = target.kind === 'layer' ? mutations.update : mutations.updateFeature
		mutation.mutate({ id: target.id, name }, done)
	}

	function handleDelete(target: { kind: 'layer' | 'feature'; id: string }) {
		const done = { onSuccess: closeDialog }
		const mutation = target.kind === 'layer' ? mutations.remove : mutations.deleteFeature
		mutation.mutate({ id: target.id }, done)
	}

	if (isError) return <LoadError onRetry={() => void refetch()} />

	const settingsLayer = tree?.layers.find((layer) => layer.id === settingsLayerId)
	if (tree && settingsLayer && canEdit) {
		return (
			<LayerSettings
				key={settingsLayer.id}
				layer={settingsLayer}
				tree={tree}
				link={linksByLayerId?.get(settingsLayer.id)}
				saving={mutations.update.isPending}
				onBack={() => setSettingsLayerId(null)}
				onSave={(values) => handleSaveSettings(settingsLayer.id, values)}
				onPreview={layerWorkspace.setStylePreview}
			/>
		)
	}

	const isEmpty = tree !== undefined && tree.layers.length + tree.sources.length === 0
	const Row = phone ? PhoneLayerRow : LayerRowView // A row sized for a finger
	const hasLocalChoices = Object.keys(visibilityOverrides).length > 0

	return (
		<div className="relative flex h-full flex-col" data-testid="layers-panel">
			{/* While an image is placed, its form covers the tree. */}
			<ImagePlacementPanel operationId={operationId} session={imagePlacement} tree={tree} />
			<LayersPanelHeader
				canEdit={canEdit}
				isEmpty={isEmpty}
				hasLocalChoices={hasLocalChoices}
				query={query}
				onQueryChange={setQuery}
				onReset={resetLocalVisibility}
				onImport={() => openImport({ parentLayerId: null })}
				onCatalog={() => setCatalogOpen(true)}
				onDraw={drawFromAddMenu}
				onAddLayer={() =>
					mutations.create.mutate({ operationId, name: t('workspace.layersPanel.newLayerName') })
				}
			/>

			{isEmpty ? (
				<EmptyState
					canEdit={canEdit}
					onCatalog={() => setCatalogOpen(true)}
					onImport={() => openImport({ parentLayerId: null })}
				/>
			) : (
				<DndContext sensors={drag.sensors} collisionDetection={pointerWithin} {...drag.handlers}>
					{tree && rows.length === 0 && (
						<p className="mx-2 mt-2 px-2 py-4 text-sm text-muted-foreground">
							{t('workspace.layersPanel.noResults')}
						</p>
					)}
					<div role="tree" className="flex-1 overflow-y-auto px-2 py-2">
						{tree &&
							rows.map((row) => (
								<Row
									key={row.id}
									row={row}
									tree={tree}
									canEdit={canEdit}
									canEditSources={isOperationAdmin}
									checkState={
										row.kind === 'layer'
											? layerCheckState(tree, visibilityOverrides, row.id)
											: isShownHere(visibilityOverrides, row.id, defaultVisibleOf(row))
												? 'checked'
												: 'unchecked'
									}
									defaultVisible={defaultVisibleOf(row)}
									opacity={
										row.kind === 'source'
											? (sourceOpacity[row.id] ?? row.source.defaultOpacity)
											: 100
									}
									selected={selectedLayerItemId === row.id}
									link={linksByLayerId?.get(row.id)}
									dropHint={drag.dropHint}
									onToggleExpand={toggleExpand}
									onToggleBox={toggleBox}
									onToggleDefault={toggleDefault}
									onOpacityChange={(source, value) => setSourceOpacity(source.id, value)}
									onSelect={selectRow}
									onAction={handleAction}
									onKeyboardMove={handleKeyboardMove}
								/>
							))}
					</div>
					<DragOverlay dropAnimation={null}>
						{drag.draggedRow && (
							<div className="flex w-fit items-center gap-2 rounded-md border bg-background px-3 py-1.5 text-sm shadow-lg">
								<Layers className="size-4 text-muted-foreground" />
								{rowName(drag.draggedRow)}
							</div>
						)}
					</DragOverlay>
				</DndContext>
			)}

			{tree && (
				<LayerDialogs
					request={dialog}
					tree={tree}
					onClose={closeDialog}
					onRename={handleRename}
					onMove={(subject, parentLayerId) => {
						applyMove(planMove(tree, subject, { type: 'into', layerId: parentLayerId }))
						closeDialog()
					}}
					onDelete={handleDelete}
				/>
			)}
			<LayerExportDialog
				request={exportRequest}
				tree={tree}
				linksByLayerId={linksByLayerId}
				onClose={() => setExportRequest(null)}
			/>
			<RowConvertDialog
				operationId={operationId}
				row={convertRow}
				tree={tree}
				poiTypes={poiTypes}
				zoneTypes={zoneTypes}
				onClose={() => setConvertRow(null)}
				onLocate={onLocate}
				onConverted={() => selectLayerItem(null)}
			/>
			{canEdit && (
				<AddMapLayerDialog
					open={catalogOpen}
					onOpenChange={setCatalogOpen}
					tier={{ kind: 'operation', operationId }}
					perimeter={perimeter}
					canAddTiles={isOperationAdmin}
					onImportSource={(pick) => openImport(pick)}
					onImportFile={(parentLayerId) => openImport({ parentLayerId })}
					parentLayers={tree?.layers}
				/>
			)}
			{/* Only an Admin's row menu opens these. */}
			<SourceDialogs
				operationId={operationId}
				sources={tree?.sources}
				request={sourceDialog}
				onClose={() => setSourceDialog(undefined)}
			/>
			{canEdit && (
				<LayerImportWizard
					open={importPreset !== null}
					onOpenChange={(open) => {
						if (!open) setImportPreset(null)
					}}
					operationId={operationId}
					perimeter={perimeter}
					poiTypes={poiTypes}
					zoneTypes={zoneTypes}
					preset={importPreset}
					onImage={(file) => void startPlacement.fromFile(file, tree, selectedLayerItemId)}
				/>
			)}
		</div>
	)
}
