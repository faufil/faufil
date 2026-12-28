import { collectLayerSubtreeIds, layerExportFileName, summarizeLayerExport } from '@faufil/domain'
import { useMutation } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { WireLayerTree } from '@/lib/layer-tree/types'
import { useTRPC } from '@/lib/trpc'

import { downloadBlob } from '../journal-export'

const GEOJSON_MIME = 'application/geo+json'

export interface LayerExportRequest {
	id: string
	name: string
}

// Maquette 12 — « Exporter en GeoJSON » from a Calque's menu.
// `layer.export` hands back the FeatureCollection and writes the Journal entry in
// the same call; the file itself is made here, in the browser.
export function LayerExportDialog({
	request,
	tree,
	linksByLayerId,
	onClose,
}: {
	request: LayerExportRequest | null
	tree: WireLayerTree | undefined
	// The Calques liés, whose Objets stay out of the file.
	linksByLayerId: ReadonlyMap<string, unknown> | undefined
	onClose: () => void
}) {
	return (
		<Dialog
			open={request !== null && tree !== undefined}
			onOpenChange={(open) => !open && onClose()}
		>
			<DialogContent>
				{request && tree && (
					<ExportForm
						key={request.id}
						request={request}
						tree={tree}
						linkedLayerIds={new Set(linksByLayerId?.keys())}
						onClose={onClose}
					/>
				)}
			</DialogContent>
		</Dialog>
	)
}

function ExportForm({
	request,
	tree,
	linkedLayerIds,
	onClose,
}: {
	request: LayerExportRequest
	tree: WireLayerTree
	linkedLayerIds: ReadonlySet<string>
	onClose: () => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const [fileName, setFileName] = useState(() => layerExportFileName(request.name, new Date()))
	const summary = summarizeLayerExport(tree, request.id, linkedLayerIds)
	const count = summary.points + summary.lines + summary.polygons
	const hasSublayers = collectLayerSubtreeIds(tree.layers, request.id).size > 1
	const exportLayer = useMutation(
		trpc.layer.export.mutationOptions({
			onSuccess: (geojson) => {
				const trimmed = fileName.trim()
				const name = trimmed.endsWith('.geojson') ? trimmed : `${trimmed}.geojson`
				downloadBlob(name, new Blob([JSON.stringify(geojson)], { type: GEOJSON_MIME }))
				onClose()
			},
			onError: () => toast.error(t('workspace.layersPanel.errors.generic')),
		}),
	)
	const prefix = 'workspace.layersPanel.exportDialog'
	const counts = [
		{ key: 'polygons', value: summary.polygons },
		{ key: 'lines', value: summary.lines },
		{ key: 'points', value: summary.points },
	]
		.filter(({ value }) => value > 0)
		.map(({ key, value }) => t(`${prefix}.${key}`, { count: value }))
		.join(', ')

	return (
		<form
			className="flex flex-col gap-4"
			onSubmit={(event) => {
				event.preventDefault()
				if (count > 0 && fileName.trim()) exportLayer.mutate({ id: request.id })
			}}
		>
			<DialogHeader>
				<DialogTitle>{t(`${prefix}.title`, { name: request.name })}</DialogTitle>
				<DialogDescription>
					{t(hasSublayers ? `${prefix}.description` : `${prefix}.descriptionNoSublayers`)}
				</DialogDescription>
			</DialogHeader>
			<div className="rounded-lg bg-muted/60 px-3 py-2 text-sm">
				<p className="flex items-center gap-1.5">
					<Check className="size-4 text-primary" />
					{count === 0 ? t(`${prefix}.empty`) : counts}
				</p>
				<p className="text-muted-foreground">
					{t(summary.linkedLayers > 0 ? `${prefix}.excludedWithLinked` : `${prefix}.excluded`)}
				</p>
			</div>
			<div className="flex flex-col gap-1.5">
				<Label htmlFor="layer-export-file-name">{t(`${prefix}.fileName`)}</Label>
				<Input
					id="layer-export-file-name"
					value={fileName}
					onChange={(event) => setFileName(event.target.value)}
				/>
			</div>
			<p className="text-sm text-muted-foreground">{t(`${prefix}.journal`)}</p>
			<DialogFooter>
				<Button type="button" variant="outline" onClick={onClose}>
					{t(`${prefix}.cancel`)}
				</Button>
				<Button type="submit" disabled={count === 0 || !fileName.trim() || exportLayer.isPending}>
					{t(`${prefix}.confirm`)}
				</Button>
			</DialogFooter>
		</form>
	)
}
