import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Download, Link2, Lock, RefreshCw, Trash2, TriangleAlert } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { ConfirmDeleteDialog } from '@/components/confirm-delete-dialog'
import { Button } from '@/components/ui/button'
import { LayerImportApiError, refreshLink } from '@/lib/layer-import-api'
import type { WireLayer } from '@/lib/layer-tree/types'
import { useTRPC } from '@/lib/trpc'

import type { LayerMutations } from '../use-layer-mutations'
import { formatSize, hasObjectCount } from './linked-amount'
import type { WireLayerLink } from './use-layer-links'

function sourceLabel(link: WireLayerLink): string {
	if (link.sourceUrl) {
		try {
			return new URL(link.sourceUrl).host
		} catch {
			return link.sourceUrl
		}
	}
	return link.originalName
}

// Maquette 7 — the sheet of a Calque lié: where it comes from, when it was
// refreshed, how big it is, and the state of its conversion. Read-only: the
// objects are looked at on the map, never edited. « Actualiser » runs the
// conversion again (from the address, or from a file dropped again), « Retirer »
// removes the Calque and its file.
export function LinkedLayerSheet({
	operationId,
	layer,
	link,
	canEdit,
	authorName,
	mutations,
	onBack,
}: {
	operationId: string
	layer: WireLayer
	link: WireLayerLink
	canEdit: boolean
	authorName: string | undefined
	mutations: LayerMutations
	onBack: () => void
}) {
	const { t, i18n } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const prefix = 'workspace.layersPanel.linked'
	const fileInputRef = useRef<HTMLInputElement>(null)
	const [confirmRemove, setConfirmRemove] = useState(false)
	const [starting, setStarting] = useState(false)
	const running = link.status === 'running' || starting

	async function refresh(file?: File) {
		setStarting(true)
		try {
			await refreshLink(operationId, layer.id, file)
			// The 202 means the link is now `running`: reading it again starts the polling.
			await queryClient.invalidateQueries({
				queryKey: trpc.layerLink.list.queryKey({ operationId }),
			})
		} catch (error) {
			const code = error instanceof LayerImportApiError ? error.code : 'unknown'
			toast.error(
				t(`workspace.layersPanel.importWizard.errors.${code}.title`, {
					defaultValue: t(`${prefix}.refreshError`),
				}),
			)
		} finally {
			setStarting(false)
		}
	}

	function onRefreshClick() {
		if (link.sourceKind === 'file') fileInputRef.current?.click()
		else void refresh()
	}

	const rows: [string, string][] = [
		[t(`${prefix}.source`), sourceLabel(link)],
		[
			t(`${prefix}.updated`),
			new Date(link.refreshedAt ?? link.createdAt).toLocaleString(i18n.language, {
				day: 'numeric',
				month: 'short',
				hour: '2-digit',
				minute: '2-digit',
			}),
		],
		[t(`${prefix}.size`), formatSize(link.sizeBytes, i18n.language)],
		...(authorName ? [[t(`${prefix}.addedBy`), authorName] as [string, string]] : []),
	]

	return (
		<div className="flex h-full flex-col" data-testid="linked-layer-sheet">
			<div className="flex flex-col gap-1 border-b px-4 py-3">
				<button
					type="button"
					onClick={onBack}
					className="flex w-fit items-center gap-1 text-xs text-primary hover:underline"
				>
					<ArrowLeft className="size-3.5" />
					{t('workspace.layersPanel.settings.back')}
				</button>
				<h2 className="flex items-center gap-2 text-base font-semibold">
					<Link2 className="size-4" />
					{layer.name}
				</h2>
				<p className="flex items-center gap-2 text-xs text-muted-foreground">
					<span className="flex items-center gap-1 rounded-full bg-muted px-1.5">
						<Lock className="size-3" />
						{t(`${prefix}.readOnly`)}
					</span>
					{hasObjectCount(link) && t(`${prefix}.count`, { count: link.featureCount })}
				</p>
			</div>

			<div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-4 text-sm">
				<dl className="flex flex-col gap-2">
					{rows.map(([label, value]) => (
						<div key={label} className="flex justify-between gap-4">
							<dt className="text-muted-foreground">{label}</dt>
							<dd className="truncate text-right">{value}</dd>
						</div>
					))}
				</dl>

				{running && (
					<div className="flex flex-col gap-2 rounded-lg border p-3" data-testid="linked-running">
						<p className="flex items-center gap-2 font-medium">
							<RefreshCw className="size-4 animate-spin" />
							{t(`${prefix}.refreshing`)}
						</p>
						<div className="h-1.5 overflow-hidden rounded-full bg-muted">
							<div className="h-full w-1/3 animate-pulse rounded-full bg-primary" />
						</div>
						<p className="text-xs text-muted-foreground">{t(`${prefix}.refreshingHelp`)}</p>
					</div>
				)}

				{link.status === 'failed' && !running && (
					<div
						className="flex flex-col gap-1 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-destructive"
						data-testid="linked-failed"
					>
						<p className="flex items-center gap-2 font-medium">
							<TriangleAlert className="size-4" />
							{t(`${prefix}.failedTitle`)}
						</p>
						<p>{link.errorMessage || t(`${prefix}.failedFallback`)}</p>
					</div>
				)}

				<p className="text-muted-foreground">{t(`${prefix}.clickHint`)}</p>
			</div>

			{canEdit && (
				<div className="flex items-center justify-between gap-2 border-t px-4 py-3">
					<Button
						type="button"
						variant="ghost"
						className="text-destructive"
						onClick={() => setConfirmRemove(true)}
					>
						<Trash2 className="size-4" />
						{t(`${prefix}.remove`)}
					</Button>
					<Button type="button" variant="outline" disabled title={t(`${prefix}.exportSoon`)}>
						<Download className="size-4" />
						{t(`${prefix}.export`)}
					</Button>
					<Button type="button" variant="outline" disabled={running} onClick={onRefreshClick}>
						<RefreshCw className="size-4" />
						{t(`${prefix}.refresh`)}
					</Button>
					<input
						ref={fileInputRef}
						type="file"
						accept=".geojson,.json,.kml,.gpx,.gpkg,.zip"
						className="hidden"
						data-testid="linked-refresh-file"
						onChange={(event) => {
							const file = event.target.files?.[0]
							event.target.value = ''
							if (file) void refresh(file)
						}}
					/>
				</div>
			)}

			<ConfirmDeleteDialog
				open={confirmRemove}
				onOpenChange={setConfirmRemove}
				name={layer.name}
				isPending={mutations.remove.isPending}
				onConfirm={() =>
					mutations.remove.mutate(
						{ id: layer.id },
						{
							onSuccess: () => {
								setConfirmRemove(false)
								onBack()
							},
						},
					)
				}
			/>
		</div>
	)
}
