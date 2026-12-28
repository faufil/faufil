import { countLayerSubtree } from '@faufil/domain'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from '@/components/ui/alert-dialog'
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
import { type MoveSubject, moveTargets } from '@/lib/layer-tree/move'
import type { WireLayerTree as LayerTree } from '@/lib/layer-tree/types'

// What a row's menu can ask for; the panel holds at most one open at a time.
export type LayerDialogRequest =
	| { type: 'rename'; kind: 'layer' | 'feature'; id: string; name: string }
	| { type: 'move'; subject: MoveSubject; name: string }
	| { type: 'delete'; kind: 'layer' | 'feature'; id: string; name: string }

interface LayerDialogsProps {
	request: LayerDialogRequest | null
	tree: LayerTree
	onClose: () => void
	onRename: (request: { kind: 'layer' | 'feature'; id: string }, name: string) => void
	onMove: (subject: MoveSubject, parentLayerId: string | null) => void
	onDelete: (request: { kind: 'layer' | 'feature'; id: string }) => void
}

export function LayerDialogs({
	request,
	tree,
	onClose,
	onRename,
	onMove,
	onDelete,
}: LayerDialogsProps) {
	return (
		<>
			<RenameDialog
				key={request?.type === 'rename' ? request.id : 'rename'}
				request={request?.type === 'rename' ? request : null}
				onClose={onClose}
				onRename={onRename}
			/>
			<MoveDialog
				request={request?.type === 'move' ? request : null}
				tree={tree}
				onClose={onClose}
				onMove={onMove}
			/>
			<DeleteDialog
				request={request?.type === 'delete' ? request : null}
				tree={tree}
				onClose={onClose}
				onDelete={onDelete}
			/>
		</>
	)
}

function RenameDialog({
	request,
	onClose,
	onRename,
}: {
	request: Extract<LayerDialogRequest, { type: 'rename' }> | null
	onClose: () => void
	onRename: LayerDialogsProps['onRename']
}) {
	const { t } = useTranslation()
	const [name, setName] = useState(request?.name ?? '')
	const trimmed = name.trim()
	return (
		<Dialog open={request !== null} onOpenChange={(open) => !open && onClose()}>
			<DialogContent>
				<form
					className="flex flex-col gap-4"
					onSubmit={(event) => {
						event.preventDefault()
						if (request && trimmed) onRename(request, trimmed)
					}}
				>
					<DialogHeader>
						<DialogTitle>
							{t('workspace.layersPanel.rename.title', { name: request?.name })}
						</DialogTitle>
					</DialogHeader>
					<div className="flex flex-col gap-1.5">
						<Label htmlFor="layer-rename-input">{t('workspace.layersPanel.rename.label')}</Label>
						<Input
							id="layer-rename-input"
							value={name}
							maxLength={120}
							autoFocus
							onChange={(event) => setName(event.target.value)}
						/>
					</div>
					<DialogFooter>
						<Button type="button" variant="outline" onClick={onClose}>
							{t('workspace.layersPanel.rename.cancel')}
						</Button>
						<Button type="submit" disabled={!trimmed}>
							{t('workspace.layersPanel.rename.save')}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}

// The menu path to a move: the same `layer.move` a drop or Maj + arrow ends in.
function MoveDialog({
	request,
	tree,
	onClose,
	onMove,
}: {
	request: Extract<LayerDialogRequest, { type: 'move' }> | null
	tree: LayerTree
	onClose: () => void
	onMove: LayerDialogsProps['onMove']
}) {
	const { t } = useTranslation()
	const allowed = request ? new Set(moveTargets(tree, request.subject)) : new Set<string>()
	// An Objet never lives at the root.
	const canGoToRoot = request?.subject.kind !== 'feature'
	return (
		<Dialog open={request !== null} onOpenChange={(open) => !open && onClose()}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>
						{t('workspace.layersPanel.moveDialog.title', { name: request?.name })}
					</DialogTitle>
					<DialogDescription>{t('workspace.layersPanel.moveDialog.description')}</DialogDescription>
				</DialogHeader>
				<ul className="flex max-h-72 flex-col gap-1 overflow-y-auto">
					{canGoToRoot && (
						<li>
							<Button
								type="button"
								variant="ghost"
								className="w-full justify-start"
								onClick={() => request && onMove(request.subject, null)}
							>
								{t('workspace.layersPanel.moveDialog.root')}
							</Button>
						</li>
					)}
					{tree.layers
						.filter((layer) => allowed.has(layer.id))
						.map((layer) => (
							<li key={layer.id}>
								<Button
									type="button"
									variant="ghost"
									className="w-full justify-start"
									onClick={() => request && onMove(request.subject, layer.id)}
								>
									{layerPath(tree, layer.id)}
								</Button>
							</li>
						))}
				</ul>
				<DialogFooter>
					<Button type="button" variant="outline" onClick={onClose}>
						{t('workspace.layersPanel.moveDialog.cancel')}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}

function layerPath(tree: LayerTree, layerId: string): string {
	const names: string[] = []
	const seen = new Set<string>()
	let cursor: string | null = layerId
	while (cursor && !seen.has(cursor)) {
		seen.add(cursor)
		const layer = tree.layers.find((candidate) => candidate.id === cursor)
		if (!layer) break
		names.unshift(layer.name)
		cursor = layer.parentLayerId
	}
	return names.join(' / ')
}

// Maquette 13: the count the dialog shows is the one the server then returns.
function DeleteDialog({
	request,
	tree,
	onClose,
	onDelete,
}: {
	request: Extract<LayerDialogRequest, { type: 'delete' }> | null
	tree: LayerTree
	onClose: () => void
	onDelete: LayerDialogsProps['onDelete']
}) {
	const { t } = useTranslation()
	const counts =
		request?.kind === 'layer'
			? countLayerSubtree(tree.layers, tree.features, tree.sources, request.id)
			: null
	const body =
		request?.kind === 'layer' && counts
			? t('workspace.layersPanel.deleteDialog.bodyLayer', {
					layers: t('workspace.layersPanel.deleteDialog.layers', { count: counts.layers }),
					features: t('workspace.layersPanel.deleteDialog.features', { count: counts.features }),
					sources: t('workspace.layersPanel.deleteDialog.sources', { count: counts.sources }),
				})
			: t('workspace.layersPanel.deleteDialog.bodyFeature')
	return (
		<AlertDialog open={request !== null} onOpenChange={(open) => !open && onClose()}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>
						{t('workspace.layersPanel.deleteDialog.title', { name: request?.name })}
					</AlertDialogTitle>
					<AlertDialogDescription>{body}</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>{t('workspace.layersPanel.deleteDialog.cancel')}</AlertDialogCancel>
					<AlertDialogAction onClick={() => request && onDelete(request)}>
						{t('workspace.layersPanel.deleteDialog.confirm')}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}
