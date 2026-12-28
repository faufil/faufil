import { MapPin, Pentagon, Spline, Undo2 } from 'lucide-react'
import type { ComponentType } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import { ConfirmCancelPopup } from './confirm-cancel-popup'
import type { DrawStatus } from './use-layer-drawing'
import type { LayerDrawTool, useLayerWorkspace } from './use-layer-workspace'

// Maquette 2 — the drawing toolbar over the map (Point, Ligne, Polygone), the
// hint bar while a shape is being traced, and the confirm bar of a shape edit.
const TOOLS: { tool: LayerDrawTool; key: string; icon: ComponentType<{ className?: string }> }[] = [
	{ tool: 'Point', key: 'point', icon: MapPin },
	{ tool: 'LineString', key: 'line', icon: Spline },
	{ tool: 'Polygon', key: 'polygon', icon: Pentagon },
]

interface LayerDrawOverlayProps {
	layerWorkspace: ReturnType<typeof useLayerWorkspace>
	canEdit: boolean
	zoneSessionOpen: boolean
	// The map has loaded and terra-draw is bound to it: before that a click would
	// land on nothing.
	ready: boolean
	status: DrawStatus | null
	onUndoVertex: () => void
	onSaveShape: () => void
	onCancelShape: () => void
}

export function LayerDrawOverlay({
	layerWorkspace,
	canEdit,
	zoneSessionOpen,
	ready,
	status,
	onUndoVertex,
	onSaveShape,
	onCancelShape,
}: LayerDrawOverlayProps) {
	const { t } = useTranslation()
	const { drawTool, setDrawTool, calquesTabOpen, editingShapeId, setEditingShapeId } =
		layerWorkspace

	if (editingShapeId) {
		return (
			<ConfirmCancelPopup
				className="bottom-4 left-1/2 -translate-x-1/2"
				onConfirm={onSaveShape}
				onCancel={onCancelShape}
			/>
		)
	}

	if (!canEdit || !calquesTabOpen || zoneSessionOpen || layerWorkspace.imagePlacement.draft)
		return null

	const hint = drawTool
		? t(`workspace.layerDraw.hint.${drawTool}`, { count: status?.vertices ?? 0 })
		: null
	const area =
		status?.areaHectares != null
			? t('workspace.layerDraw.area', {
					value: status.areaHectares.toLocaleString(undefined, { maximumFractionDigits: 1 }),
				})
			: null

	return (
		<>
			<div
				role="toolbar"
				aria-label={t('workspace.layerDraw.toolbar')}
				data-testid="layer-draw-toolbar"
				className="absolute top-[72px] left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-lg bg-popover p-1 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10"
			>
				{TOOLS.map(({ tool, key, icon: Icon }) => (
					<button
						key={tool}
						type="button"
						aria-pressed={drawTool === tool}
						disabled={!ready}
						onClick={() => {
							setEditingShapeId(null)
							setDrawTool(drawTool === tool ? null : tool)
						}}
						className={cn(
							'flex items-center gap-1.5 rounded-md px-3 py-1.5 hover:bg-accent disabled:opacity-50',
							drawTool === tool && 'bg-primary text-primary-foreground hover:bg-primary/90',
						)}
					>
						<Icon className="size-4" />
						{t(`workspace.layerDraw.tool.${key}`)}
					</button>
				))}
			</div>
			{hint && (
				<div
					data-testid="layer-draw-hint"
					className="absolute bottom-4 left-1/2 z-40 flex w-max max-w-[92%] -translate-x-1/2 items-center gap-3 rounded-lg bg-foreground px-4 py-2 text-sm text-background shadow-lg"
				>
					<span>
						{hint}
						{area && <span className="ml-2 opacity-80">{area}</span>}
					</span>
					{drawTool !== 'Point' && (
						<button
							type="button"
							disabled={(status?.vertices ?? 0) === 0}
							onClick={onUndoVertex}
							className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-background/30 px-2.5 py-1 hover:bg-background/10 disabled:opacity-50"
						>
							<Undo2 className="size-4" />
							{t('workspace.layerDraw.undoVertex')}
						</button>
					)}
				</div>
			)}
		</>
	)
}
