import { updatePoiInputSchema } from '@faufil/domain'
import { useMutation, useQuery } from '@tanstack/react-query'
import { AlertTriangle, RotateCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ConfirmDeleteDialog } from '@/components/confirm-delete-dialog'
import { EntityFormDialog } from '@/components/entity-form-dialog'
import { FormField } from '@/components/form-field'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useEditEntityDialog } from '@/hooks/use-edit-entity-dialog'
import { useInvalidateOnSuccess } from '@/hooks/use-invalidate-on-success'
import { useTRPC } from '@/lib/trpc'

import type { AssetRow, PoiRow } from './rows'

export { AssignPoiToAssetDialog } from './assign-poi-to-asset-dialog'

export function EditPoiDialog({
	poi,
	operationId,
	poiTypes,
	onOpenChange,
}: {
	poi: PoiRow | null
	operationId: string
	poiTypes: { id: string; name: string }[]
	onOpenChange: (open: boolean) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.poi.list.queryKey({ operationId }))

	const updatePoi = useMutation(trpc.poi.update.mutationOptions({ onSuccess: invalidate }))

	const { register, errors, isSubmitting, onSubmit } = useEditEntityDialog({
		schema: updatePoiInputSchema,
		values: poi
			? { id: poi.id, name: poi.name, poiTypeId: poi.poiTypeId, dangerous: poi.dangerous }
			: undefined,
		onClose: () => onOpenChange(false),
		mutation: updatePoi,
	})

	return (
		<EntityFormDialog
			open={!!poi}
			onOpenChange={onOpenChange}
			title={t('workspace.poi.editTitle')}
			isSubmitting={isSubmitting}
			onSubmit={onSubmit}
		>
			<input type="hidden" {...register('id')} />
			<FormField id="edit-poi-name" label={t('workspace.poi.name')} error={errors.name?.message}>
				<Input id="edit-poi-name" {...register('name')} />
			</FormField>
			<FormField
				id="edit-poi-type"
				label={t('workspace.poi.type')}
				error={errors.poiTypeId?.message}
			>
				<Select id="edit-poi-type" {...register('poiTypeId')}>
					{poiTypes.map((poiType) => (
						<option key={poiType.id} value={poiType.id}>
							{poiType.name}
						</option>
					))}
				</Select>
			</FormField>
			<label htmlFor="edit-poi-dangerous" className="flex items-center gap-2 text-sm">
				<input id="edit-poi-dangerous" type="checkbox" {...register('dangerous')} />
				{t('workspace.poi.dangerous')}
			</label>
		</EntityFormDialog>
	)
}

// Checklist rather than a form dialog (EntityFormDialog/CreateEntityDialog are
// react-hook-form-based single-submit dialogs) — each row toggles its own
// assign/unassign mutation immediately, there's no single payload to submit.
export function AssignAssetsToPoiDialog({
	poi,
	assets,
	operationId,
	onOpenChange,
}: {
	poi: PoiRow | null
	assets: AssetRow[]
	operationId: string
	onOpenChange: (open: boolean) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()

	const { data: assignedRows } = useQuery(
		trpc.poiAssignment.listForPoi.queryOptions({ poiId: poi?.id ?? '' }, { enabled: !!poi }),
	)
	const assignedByAssetId = new Map((assignedRows ?? []).map((row) => [row.assetId, row]))
	// §5.4 — most recent computed route per active dispatch, keyed by poiAssignmentId (same
	// query the map's route-line layer uses, see operation-map.tsx).
	const { data: routes } = useQuery(
		trpc.poiAssignment.listRoutes.queryOptions({ operationId }, { enabled: !!poi }),
	)
	const routeByAssignmentId = new Map((routes ?? []).map((route) => [route.poiAssignmentId, route]))
	// One check per Operation, not per Moyen: told before any route
	// request is even made, not discovered one AlertTriangle at a time as each dispatch
	// individually fails.
	const { data: coverage } = useQuery(
		trpc.routing.coverage.queryOptions({ operationId }, { enabled: !!poi }),
	)

	const invalidateForPoi = useInvalidateOnSuccess(
		trpc.poiAssignment.listForPoi.queryKey({ poiId: poi?.id ?? '' }),
	)
	const invalidateActive = useInvalidateOnSuccess(trpc.poiAssignment.listActive.queryKey())
	const invalidate = () => {
		invalidateForPoi()
		invalidateActive()
	}
	const assign = useMutation(trpc.poiAssignment.assign.mutationOptions({ onSuccess: invalidate }))
	const unassign = useMutation(
		trpc.poiAssignment.unassign.mutationOptions({ onSuccess: invalidate }),
	)
	const invalidateRoutes = useInvalidateOnSuccess(
		trpc.poiAssignment.listRoutes.queryKey({ operationId }),
	)
	const recalculateRoute = useMutation(
		trpc.poiAssignment.recalculateRoute.mutationOptions({ onSuccess: invalidateRoutes }),
	)

	return (
		<Dialog open={!!poi} onOpenChange={onOpenChange}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{t('workspace.poi.assignAsset')}</DialogTitle>
				</DialogHeader>
				{coverage?.status === 'ok' && !coverage.covered && (
					<Alert
						variant="warning"
						data-testid="routing-coverage-warning"
						className="flex items-start gap-2 px-2 py-1.5 text-xs"
					>
						<AlertTriangle className="size-3.5 shrink-0" />
						<span>{t('workspace.poi.routingCoverageWarning')}</span>
					</Alert>
				)}
				<div className="flex max-h-80 flex-col gap-1 overflow-y-auto">
					{assets.length === 0 && (
						<p className="text-sm text-muted-foreground">{t('assets.empty')}</p>
					)}
					{assets.map((asset) => {
						const assignedRow = assignedByAssetId.get(asset.id)
						const route = assignedRow ? routeByAssignmentId.get(assignedRow.id) : undefined
						const routeStatusLabel =
							route?.status === 'not_found'
								? t('workspace.poi.routeNotFound')
								: t('workspace.poi.routeUnavailable')
						return (
							<div
								key={asset.id}
								className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted"
							>
								<label
									htmlFor={`assign-asset-${asset.id}`}
									className="flex min-w-0 flex-1 items-center gap-2"
								>
									<input
										id={`assign-asset-${asset.id}`}
										type="checkbox"
										checked={!!assignedRow}
										disabled={!poi || assign.isPending || unassign.isPending}
										onChange={(event) => {
											if (!poi) return
											if (event.target.checked) {
												assign.mutate({ poiId: poi.id, assetId: asset.id })
											} else if (assignedRow) {
												unassign.mutate({ id: assignedRow.id })
											}
										}}
									/>
									<span className="flex-1 truncate">{asset.name}</span>
								</label>
								{assignedRow && (
									<>
										<span className="text-xs text-muted-foreground">
											{assignedRow.acknowledgedAt
												? t('workspace.poi.seen')
												: t('workspace.poi.notSeen')}
										</span>
										<span className="text-xs text-muted-foreground">
											{assignedRow.arrivedAt
												? t('workspace.poi.arrived')
												: t('workspace.poi.notArrived')}
										</span>
										{/* `computing` is a transient in-flight state, not a
									failure; excluded here so it doesn't flash a false "unavailable"
									warning mid-recompute. */}
										{route && route.status !== 'ok' && route.status !== 'computing' && (
											<Tooltip>
												<TooltipTrigger asChild>
													<span role="img" aria-label={routeStatusLabel}>
														<AlertTriangle className="size-3.5 shrink-0 text-warning" />
													</span>
												</TooltipTrigger>
												<TooltipContent>{routeStatusLabel}</TooltipContent>
											</Tooltip>
										)}
										<Button
											variant="ghost"
											size="icon-xs"
											aria-label={t('workspace.poi.recalculateRoute')}
											disabled={recalculateRoute.isPending}
											onClick={(event) => {
												event.preventDefault()
												event.stopPropagation()
												recalculateRoute.mutate({ id: assignedRow.id })
											}}
										>
											<RotateCw />
										</Button>
									</>
								)}
							</div>
						)
					})}
				</div>
			</DialogContent>
		</Dialog>
	)
}

export function DeletePoiDialog({
	poi,
	operationId,
	onOpenChange,
}: {
	poi: PoiRow | null
	operationId: string
	onOpenChange: (open: boolean) => void
}) {
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.poi.list.queryKey({ operationId }))

	const deletePoi = useMutation(
		trpc.poi.delete.mutationOptions({
			onSuccess: () => {
				invalidate()
				onOpenChange(false)
			},
		}),
	)

	return (
		<ConfirmDeleteDialog
			open={!!poi}
			onOpenChange={onOpenChange}
			name={poi?.name ?? ''}
			isPending={deletePoi.isPending}
			error={deletePoi.error}
			onConfirm={() => poi && deletePoi.mutate({ id: poi.id })}
		/>
	)
}
