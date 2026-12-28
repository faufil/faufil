// The POI tab's "Lots importés" section (it left the
// map's Calques control), pulled out of the panel (the file size ratchet's own house pattern: a
// self-contained visual unit gets its own file rather than growing an
// existing one past its tracked baseline).

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Archive, Crosshair, Eye, EyeOff, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { ImportBatchRow } from '@/components/import-batch-dialogs'
import { DeleteImportBatchDialog, RenameImportBatchDialog } from '@/components/import-batch-dialogs'
import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { formatImportBatchContentSummary } from '@/lib/import-batch-content-summary'
import { useTRPC } from '@/lib/trpc'

import type { ImportBatchPopoverRow } from './use-import-batches'

interface ImportBatchesPopoverSectionProps {
	operationId: string
	activeRows: ImportBatchPopoverRow[]
	archivedRows: ImportBatchPopoverRow[]
	visibleCount: number
	onToggleHidden: (batchId: string) => void
	onFrameBatch: (batchId: string) => void
	// "Un membre sans droit d'écriture ne voit ni « Importer » ni les
	// actions de lot (masqués, pas grisés) ; il voit les lots et peut les
	// masquer localement." The œil and "Cadrer sur le lot" (a plain camera
	// move, same door as the POI panel's own always-visible "Localiser" —
	// poi-panel.tsx's RowActions) stay open to every viewer; only the
	// Renommer/Archiver/Supprimer menu — the server-enforced ADMIN/EDITOR
	// door, `requireImportBatchEditScope` — is gated.
	canManage: boolean
}

export function ImportBatchesPopoverSection({
	operationId,
	activeRows,
	archivedRows,
	visibleCount,
	onToggleHidden,
	onFrameBatch,
	canManage,
}: ImportBatchesPopoverSectionProps) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	const [showArchived, setShowArchived] = useState(false)
	const [renamingBatch, setRenamingBatch] = useState<ImportBatchRow | null>(null)
	const [deletingBatch, setDeletingBatch] = useState<ImportBatchRow | null>(null)

	const invalidateBatches = () =>
		queryClient.invalidateQueries({ queryKey: trpc.importBatch.list.queryKey({ operationId }) })
	const archiveBatch = useMutation(
		trpc.importBatch.archive.mutationOptions({ onSuccess: invalidateBatches }),
	)
	const unarchiveBatch = useMutation(
		trpc.importBatch.unarchive.mutationOptions({ onSuccess: invalidateBatches }),
	)

	// The dialogs below expect the fuller `ImportBatchRow` shape (poiCount/
	// zoneCount/createdAt/…) `importBatch.list` returns — this section only
	// carries the trimmed `ImportBatchPopoverRow` it needs for its own rows, so
	// a rename/delete request is resolved back against the query cache rather
	// than duplicating every field on this narrower row type.
	function resolveFullRow(id: string): ImportBatchRow | null {
		const cached = queryClient.getQueryData<ImportBatchRow[]>(
			trpc.importBatch.list.queryKey({ operationId }),
		)
		return cached?.find((row) => row.id === id) ?? null
	}

	return (
		<div className="flex flex-col gap-2 border-t pt-3">
			<span className="text-xs font-medium text-muted-foreground uppercase">
				{t('workspace.map.layers.batchesSectionTitle')}
				{activeRows.length > 0 &&
					t('workspace.map.layers.batchesActiveSuffix', { count: visibleCount })}
			</span>

			{activeRows.length === 0 ? (
				<p className="text-sm text-muted-foreground">{t('workspace.map.layers.batchesEmpty')}</p>
			) : (
				<div className="flex max-h-56 flex-col gap-1 overflow-y-auto">
					{activeRows.map((row) => (
						<div
							key={row.id}
							className="flex items-center gap-1.5"
							style={row.hiddenLocally ? { opacity: 0.5 } : undefined}
						>
							<Button
								variant="ghost"
								size="icon-xs"
								aria-pressed={!row.hiddenLocally}
								aria-label={t(
									row.hiddenLocally
										? 'workspace.map.layers.showBatch'
										: 'workspace.map.layers.hideBatch',
									{ name: row.name },
								)}
								onClick={() => onToggleHidden(row.id)}
							>
								{row.hiddenLocally ? <EyeOff /> : <Eye />}
							</Button>
							<div className="min-w-0 flex-1">
								<div className="truncate text-sm">{row.name}</div>
								<div className="truncate text-[11px] text-muted-foreground">
									{formatImportBatchContentSummary(t, row.poiCount, row.zoneCount)}
									{' · '}
									{row.format === 'geojson' ? 'GeoJSON' : 'KML'}
								</div>
							</div>
							<Button
								variant="ghost"
								size="icon-xs"
								aria-label={t('workspace.imports.frameBatch')}
								onClick={() => onFrameBatch(row.id)}
							>
								<Crosshair />
							</Button>
							{canManage && (
								<DropdownMenu>
									<DropdownMenuTrigger asChild>
										<Button
											variant="ghost"
											size="icon-xs"
											aria-label={t('workspace.imports.rowMenuLabel')}
										>
											<MoreHorizontal />
										</Button>
									</DropdownMenuTrigger>
									<DropdownMenuContent align="end" className="min-w-48">
										<DropdownMenuItem onSelect={() => setRenamingBatch(resolveFullRow(row.id))}>
											<Pencil />
											{t('workspace.imports.rename')}
										</DropdownMenuItem>
										<DropdownMenuItem onSelect={() => archiveBatch.mutate({ id: row.id })}>
											<Archive />
											{t('workspace.imports.archive')}
										</DropdownMenuItem>
										<DropdownMenuSeparator />
										<DropdownMenuItem
											variant="destructive"
											onSelect={() => setDeletingBatch(resolveFullRow(row.id))}
										>
											<Trash2 />
											{t('workspace.imports.deleteAction')}
										</DropdownMenuItem>
									</DropdownMenuContent>
								</DropdownMenu>
							)}
						</div>
					))}
				</div>
			)}

			{archivedRows.length > 0 && (
				<div className="flex flex-col gap-1">
					<button
						type="button"
						className="text-left text-xs text-primary hover:underline"
						onClick={() => setShowArchived((current) => !current)}
					>
						{t('workspace.imports.archivedCount', { count: archivedRows.length })}
					</button>
					{showArchived &&
						archivedRows.map((row) => (
							<div key={row.id} className="flex items-center justify-between gap-2 pl-1">
								<span className="truncate text-sm text-muted-foreground">{row.name}</span>
								{canManage && (
									<button
										type="button"
										className="shrink-0 text-xs text-primary hover:underline"
										onClick={() => unarchiveBatch.mutate({ id: row.id })}
									>
										{t('workspace.imports.unarchive')}
									</button>
								)}
							</div>
						))}
				</div>
			)}

			<RenameImportBatchDialog
				batch={renamingBatch}
				operationId={operationId}
				onOpenChange={(open) => !open && setRenamingBatch(null)}
			/>
			<DeleteImportBatchDialog
				batch={deletingBatch}
				operationId={operationId}
				onOpenChange={(open) => !open && setDeletingBatch(null)}
				onArchiveInstead={(batch) => archiveBatch.mutate({ id: batch.id })}
			/>
		</div>
	)
}
