import { useQuery } from '@tanstack/react-query'
import { MapPin, Pentagon, Spline } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'
import { drawDestinationLayerId, layerPathLabel } from '@/lib/layer-tree/draw-destination'
import { useTRPC } from '@/lib/trpc'

import type { useLayerWorkspace } from '../use-layer-workspace'
import { useLayerLinks } from './linked/use-layer-links'

const TOOL_ICON = { Point: MapPin, LineString: Spline, Polygon: Pentagon } as const

// Maquette 2 — at the top of the panel while a tool is picked: where the next
// shape goes, with « Changer ». Without a selected Calque the first stroke
// creates a « Sans titre » one at the root.
export function LayerDrawBanner({
	operationId,
	layerWorkspace,
}: {
	operationId: string
	layerWorkspace: ReturnType<typeof useLayerWorkspace>
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { data: tree } = useQuery(trpc.layer.tree.queryOptions({ operationId }))
	const linkedLayers = useLayerLinks(operationId)
	const [pickerOpen, setPickerOpen] = useState(false)
	const { drawTool, drawLayerId, setDrawLayerId, selectedLayerItemId } = layerWorkspace
	if (!drawTool || !tree) return null

	const destinationId = drawDestinationLayerId(tree, drawLayerId, selectedLayerItemId, linkedLayers)
	const Icon = TOOL_ICON[drawTool]
	const where = destinationId
		? layerPathLabel(tree, destinationId)
		: t('workspace.layerDraw.newUntitledLayer')

	return (
		<div
			data-testid="layer-draw-banner"
			className="mx-4 mt-3 flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/5 px-3 py-2 text-sm"
		>
			<Icon className="size-4 shrink-0 text-primary" />
			<span className="flex-1">
				{t(`workspace.layerDraw.banner.${drawTool}`, { layer: where })}
			</span>
			<button
				type="button"
				className="text-primary hover:underline"
				onClick={() => setPickerOpen(true)}
			>
				{t('workspace.layerDraw.change')}
			</button>
			<Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>{t('workspace.layerDraw.pickerTitle')}</DialogTitle>
						<DialogDescription>{t('workspace.layerDraw.pickerDescription')}</DialogDescription>
					</DialogHeader>
					<ul className="flex max-h-72 flex-col gap-1 overflow-y-auto">
						<li>
							<Button
								type="button"
								variant="ghost"
								className="w-full justify-start"
								onClick={() => {
									setDrawLayerId(null)
									setPickerOpen(false)
								}}
							>
								{t('workspace.layerDraw.useSelection')}
							</Button>
						</li>
						{tree.layers
							.filter((layer) => !linkedLayers.has(layer.id))
							.map((layer) => (
								<li key={layer.id}>
									<Button
										type="button"
										variant="ghost"
										className="w-full justify-start"
										onClick={() => {
											setDrawLayerId(layer.id)
											setPickerOpen(false)
										}}
									>
										{layerPathLabel(tree, layer.id, ' / ')}
									</Button>
								</li>
							))}
					</ul>
					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => setPickerOpen(false)}>
							{t('workspace.layersPanel.moveDialog.cancel')}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	)
}
