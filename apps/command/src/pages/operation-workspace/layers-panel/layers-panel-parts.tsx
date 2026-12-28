import { Layers, Lock, MoreHorizontal, Plus, Upload } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { DeleteMapLayerDialog, EditMapLayerDialog } from '@/components/map-layer-dialogs'
import type { EditableSource } from '@/components/map-layer-dialogs/operation-sources'
import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

// The small views around the Calques tab's tree: load error, read-only notice,
// reset menu, empty state and a tile Source's dialogs. Split out of
// layers-panel.tsx.

// Edit or delete a tile Source, Admin only, once in the
// Paramètres › Calques list.
export interface SourceDialogRequest {
	type: 'edit' | 'delete'
	id: string
}

export function SourceDialogs({
	operationId,
	sources,
	request,
	onClose,
}: {
	operationId: string
	sources: EditableSource[] | undefined
	request: SourceDialogRequest | undefined
	onClose: () => void
}) {
	const source = sources?.find((candidate) => candidate.id === request?.id) ?? null
	const type = request?.type
	const close = (open: boolean) => !open && onClose()
	return (
		<>
			<EditMapLayerDialog
				mapLayer={type === 'edit' ? source : null}
				operationId={operationId}
				onOpenChange={close}
			/>
			<DeleteMapLayerDialog
				mapLayer={type === 'delete' ? source : null}
				operationId={operationId}
				onOpenChange={close}
			/>
		</>
	)
}

export function LoadError({ onRetry }: { onRetry: () => void }) {
	const { t } = useTranslation()
	return (
		<div className="flex h-full flex-col items-start gap-3 p-4">
			<p className="text-sm text-muted-foreground">{t('workspace.layersPanel.loadError')}</p>
			<Button type="button" variant="outline" onClick={onRetry}>
				{t('workspace.layersPanel.retry')}
			</Button>
		</div>
	)
}

export function ReadOnlyNotice() {
	const { t } = useTranslation()
	return (
		<p className="flex items-start gap-1.5 text-xs text-muted-foreground">
			<Lock className="mt-0.5 size-3.5 shrink-0" />
			{t('workspace.layersPanel.readOnlyNotice')}
		</p>
	)
}

export function ResetMenu({
	hasLocalChoices,
	onReset,
}: {
	hasLocalChoices: boolean
	onReset: () => void
}) {
	const { t } = useTranslation()
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					type="button"
					variant="ghost"
					size="icon-sm"
					aria-label={t('workspace.layersPanel.menuTop')}
				>
					<MoreHorizontal className="size-4" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				<DropdownMenuItem disabled={!hasLocalChoices} onSelect={onReset}>
					{t('workspace.layersPanel.resetDefault')}
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	)
}

export function EmptyState({
	canEdit,
	onCatalog,
	onImport,
}: {
	canEdit: boolean
	onCatalog: () => void
	onImport: () => void
}) {
	const { t } = useTranslation()
	return (
		<div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
			<div className="flex size-12 items-center justify-center rounded-xl bg-muted">
				<Layers className="size-6 text-muted-foreground" />
			</div>
			<h3 className="text-sm font-semibold">{t('workspace.layersPanel.empty.title')}</h3>
			<p className="text-sm text-muted-foreground">
				{t(
					canEdit ? 'workspace.layersPanel.empty.body' : 'workspace.layersPanel.empty.bodyReadOnly',
				)}
			</p>
			{canEdit && (
				<div className="flex w-full flex-col gap-2">
					<Button type="button" onClick={onCatalog}>
						<Plus className="size-4" />
						{t('workspace.layersPanel.empty.catalog')}
					</Button>
					<Button type="button" variant="outline" onClick={onImport}>
						<Upload className="size-4" />
						{t('workspace.layersPanel.empty.import')}
					</Button>
				</div>
			)}
		</div>
	)
}
