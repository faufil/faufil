import {
	createOrganizationTrackerInputSchema,
	updateOrganizationTrackerInputSchema,
} from '@faufil/domain'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, RadioTower, Trash2, Unplug } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmDeleteDialog } from '@/components/confirm-delete-dialog'
import { CreateEntityDialog } from '@/components/create-entity-dialog'
import { EntityFormDialog } from '@/components/entity-form-dialog'
import { EntityGrid } from '@/components/entity-grid'
import { FormField } from '@/components/form-field'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { useCreateEntityDialog } from '@/hooks/use-create-entity-dialog'
import { useEditEntityDialog } from '@/hooks/use-edit-entity-dialog'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'
import { OrganizationPageHead } from './organization-page-head'

type TrackerRow = RouterOutputs['organizationTracker']['list'][number]

// The device's server-resolved status (freshness on lastSeenAt + battery
// thresholds). Active is a subtle outline; the problem states use the warning
// variant with a distinguishing glyph, since the Badge palette has no destructive tone.
const STATUS_BADGE: Record<
	TrackerRow['status'],
	{ variant: 'outline' | 'warning'; icon: string; key: string }
> = {
	active: { variant: 'outline', icon: '🟢', key: 'active' },
	warning: { variant: 'warning', icon: '⏱️', key: 'warning' },
	low_battery: { variant: 'warning', icon: '🔋', key: 'lowBattery' },
	lost: { variant: 'warning', icon: '📵', key: 'lost' },
}

function TrackerStatusBadge({ status }: { status: TrackerRow['status'] }) {
	const { t } = useTranslation()
	const { variant, icon, key } = STATUS_BADGE[status]
	return (
		<Badge variant={variant}>
			{icon} {t(`trackers.status.${key}`)}
		</Badge>
	)
}

// "Mes balises": the Organization's registry of physical Meshtastic
// devices, with per-device affectation (binding to a Moyen for an Operation) + health
// mirror. `mode='public'` devices broadcast on an UNENCRYPTED public channel, flagged
// prominently. Gated to canManage (Org Admin/Éditeur), like the other Org catalogs.
export function TrackersPanel({
	organizationId,
	canManage,
}: {
	organizationId: string
	canManage: boolean
}) {
	const { t, i18n } = useTranslation()
	const trpc = useTRPC()

	const { data: devices } = useQuery(trpc.organizationTracker.list.queryOptions({ organizationId }))

	const [editing, setEditing] = useState<TrackerRow | null>(null)
	const [deleting, setDeleting] = useState<TrackerRow | null>(null)
	const [managing, setManaging] = useState<TrackerRow | null>(null)

	return (
		<section className="flex flex-col gap-5">
			<OrganizationPageHead
				title={t('trackers.title')}
				subtitle={t('trackers.subtitle')}
				action={canManage && <CreateTrackerDialog organizationId={organizationId} />}
			/>
			<EntityGrid
				items={devices}
				isLoading={false}
				loadingText=""
				emptyText={t('trackers.empty')}
				renderItem={(device) => (
					<Card>
						<CardHeader className="flex flex-row items-center gap-2 space-y-0">
							<RadioTower className="size-4 text-muted-foreground" />
							<CardTitle className="flex-1">{device.label}</CardTitle>
							<TrackerStatusBadge status={device.status} />
							{device.mode === 'public' && (
								<Badge variant="warning">⚠️ {t('trackers.unencrypted')}</Badge>
							)}
						</CardHeader>
						<CardContent className="flex flex-col gap-1 text-sm text-muted-foreground">
							<span className="font-mono text-xs">{device.nodeId}</span>
							<span>{healthLabel(t, device, i18n.language)}</span>
						</CardContent>
						{canManage && (
							<CardFooter className="flex items-center justify-end gap-1">
								<Button variant="ghost" size="sm" onClick={() => setManaging(device)}>
									{t('trackers.affectations')}
								</Button>
								<Button
									variant="ghost"
									size="icon-sm"
									aria-label={t('common.editNamed', { name: device.label })}
									onClick={() => setEditing(device)}
								>
									<Pencil />
								</Button>
								<Button
									variant="ghost"
									size="icon-sm"
									aria-label={t('common.deleteNamed', { name: device.label })}
									onClick={() => setDeleting(device)}
								>
									<Trash2 />
								</Button>
							</CardFooter>
						)}
					</Card>
				)}
			/>

			<EditTrackerDialog
				tracker={editing}
				organizationId={organizationId}
				onOpenChange={(open) => !open && setEditing(null)}
			/>
			<DeleteTrackerDialog
				tracker={deleting}
				organizationId={organizationId}
				onOpenChange={(open) => !open && setDeleting(null)}
			/>
			<AffectationsDialog
				tracker={managing}
				organizationId={organizationId}
				onOpenChange={(open) => !open && setManaging(null)}
			/>
		</section>
	)
}

function healthLabel(t: (key: string) => string, device: TrackerRow, language: string): string {
	if (!device.lastSeenAt) return t('trackers.neverSeen')
	const battery = device.lastBatteryLevel !== null ? ` · ${device.lastBatteryLevel}%` : ''
	return `${t('trackers.lastSeen')} ${new Date(device.lastSeenAt).toLocaleString(language)}${battery}`
}

function CreateTrackerDialog({ organizationId }: { organizationId: string }) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	const createTracker = useMutation(
		trpc.organizationTracker.create.mutationOptions({
			onSuccess: () =>
				queryClient.invalidateQueries({
					queryKey: trpc.organizationTracker.list.queryKey({ organizationId }),
				}),
		}),
	)

	const { open, setOpen, register, errors, isSubmitting, onSubmit } = useCreateEntityDialog({
		schema: createOrganizationTrackerInputSchema,
		defaultValues: { organizationId, mode: 'private' },
		mutation: createTracker,
	})

	return (
		<CreateEntityDialog
			open={open}
			onOpenChange={setOpen}
			label={t('trackers.create')}
			isSubmitting={isSubmitting}
			onSubmit={onSubmit}
		>
			<FormField id="ct-label" label={t('trackers.label')} error={errors.label?.message}>
				<Input id="ct-label" {...register('label')} />
			</FormField>
			<FormField id="ct-node" label={t('trackers.nodeId')} error={errors.nodeId?.message}>
				<Input id="ct-node" {...register('nodeId')} />
			</FormField>
			<FormField id="ct-mode" label={t('trackers.mode')}>
				<Select id="ct-mode" {...register('mode')}>
					<option value="private">{t('trackers.modePrivate')}</option>
					<option value="public">{t('trackers.modePublic')}</option>
				</Select>
			</FormField>
		</CreateEntityDialog>
	)
}

function EditTrackerDialog({
	tracker,
	organizationId,
	onOpenChange,
}: {
	tracker: TrackerRow | null
	organizationId: string
	onOpenChange: (open: boolean) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	const updateTracker = useMutation(
		trpc.organizationTracker.update.mutationOptions({
			onSuccess: () =>
				queryClient.invalidateQueries({
					queryKey: trpc.organizationTracker.list.queryKey({ organizationId }),
				}),
		}),
	)

	const { register, errors, isSubmitting, onSubmit } = useEditEntityDialog({
		schema: updateOrganizationTrackerInputSchema,
		values: tracker
			? { id: tracker.id, nodeId: tracker.nodeId, mode: tracker.mode, label: tracker.label }
			: undefined,
		onClose: () => onOpenChange(false),
		mutation: updateTracker,
	})

	return (
		<EntityFormDialog
			open={!!tracker}
			onOpenChange={onOpenChange}
			title={t('trackers.editTitle')}
			isSubmitting={isSubmitting}
			onSubmit={onSubmit}
		>
			<input type="hidden" {...register('id')} />
			<FormField id="et-label" label={t('trackers.label')} error={errors.label?.message}>
				<Input id="et-label" {...register('label')} />
			</FormField>
			<FormField id="et-node" label={t('trackers.nodeId')} error={errors.nodeId?.message}>
				<Input id="et-node" {...register('nodeId')} />
			</FormField>
			<FormField id="et-mode" label={t('trackers.mode')}>
				<Select id="et-mode" {...register('mode')}>
					<option value="private">{t('trackers.modePrivate')}</option>
					<option value="public">{t('trackers.modePublic')}</option>
				</Select>
			</FormField>
		</EntityFormDialog>
	)
}

function DeleteTrackerDialog({
	tracker,
	organizationId,
	onOpenChange,
}: {
	tracker: TrackerRow | null
	organizationId: string
	onOpenChange: (open: boolean) => void
}) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	const deleteTracker = useMutation(
		trpc.organizationTracker.delete.mutationOptions({
			onSuccess: () => {
				queryClient.invalidateQueries({
					queryKey: trpc.organizationTracker.list.queryKey({ organizationId }),
				})
				onOpenChange(false)
			},
		}),
	)

	return (
		<ConfirmDeleteDialog
			open={!!tracker}
			onOpenChange={onOpenChange}
			name={tracker?.label ?? ''}
			isPending={deleteTracker.isPending}
			error={deleteTracker.error}
			onConfirm={() => tracker && deleteTracker.mutate({ id: tracker.id })}
		/>
	)
}

// Per-device affectations: the binding history (most recent first) with an unbind on a
// live binding, and a bind form (pick an Operation of this Org, then one of its Moyens).
function AffectationsDialog({
	tracker,
	organizationId,
	onOpenChange,
}: {
	tracker: TrackerRow | null
	organizationId: string
	onOpenChange: (open: boolean) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	const [operationId, setOperationId] = useState('')
	const [assetId, setAssetId] = useState('')

	const { data: history } = useQuery({
		...trpc.organizationTracker.bindingHistory.queryOptions({
			organizationTrackerId: tracker?.id ?? '',
		}),
		enabled: !!tracker,
	})
	const { data: operations } = useQuery({
		...trpc.operation.list.queryOptions({ owningOrganizationId: organizationId }),
		enabled: !!tracker,
	})
	const { data: assets } = useQuery({
		...trpc.asset.list.queryOptions({ operationId }),
		enabled: !!operationId,
	})

	const invalidate = () =>
		queryClient.invalidateQueries({
			queryKey: trpc.organizationTracker.bindingHistory.queryKey({
				organizationTrackerId: tracker?.id ?? '',
			}),
		})

	const bind = useMutation(
		trpc.organizationTracker.bind.mutationOptions({
			onSuccess: () => {
				invalidate()
				setOperationId('')
				setAssetId('')
			},
		}),
	)
	const unbind = useMutation(
		trpc.organizationTracker.unbind.mutationOptions({ onSuccess: invalidate }),
	)

	return (
		<Dialog open={!!tracker} onOpenChange={onOpenChange}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>
						{t('trackers.affectationsFor', { label: tracker?.label ?? '' })}
					</DialogTitle>
				</DialogHeader>

				<div className="flex flex-col gap-2">
					<h4 className="text-sm font-medium">{t('trackers.bindTitle')}</h4>
					<Select
						value={operationId}
						onChange={(e) => {
							setOperationId(e.target.value)
							setAssetId('')
						}}
					>
						<option value="">{t('trackers.pickOperation')}</option>
						{operations?.map((op) => (
							<option key={op.id} value={op.id}>
								{op.name}
							</option>
						))}
					</Select>
					<Select
						value={assetId}
						onChange={(e) => setAssetId(e.target.value)}
						disabled={!operationId}
					>
						<option value="">{t('trackers.pickAsset')}</option>
						{assets?.map((asset) => (
							<option key={asset.id} value={asset.id}>
								{asset.name}
							</option>
						))}
					</Select>
					<Button
						size="sm"
						className="self-start"
						disabled={!tracker || !operationId || !assetId || bind.isPending}
						onClick={() =>
							tracker &&
							bind.mutate({
								organizationTrackerId: tracker.id,
								operationId,
								assetId,
							})
						}
					>
						{t('trackers.bind')}
					</Button>
				</div>

				<div className="flex flex-col gap-2">
					<h4 className="text-sm font-medium">{t('trackers.historyTitle')}</h4>
					{history?.length ? (
						<ul className="flex flex-col gap-2">
							{history.map((binding) => (
								<li
									key={binding.trackerId}
									className="flex items-center justify-between gap-2 rounded-md border p-2 text-sm"
								>
									<div className="flex min-w-0 flex-col">
										<span className="truncate font-medium">{binding.assetName}</span>
										<span className="truncate text-xs text-muted-foreground">
											{binding.operationName} · {t(`operations.status.${binding.operationStatus}`)}
											{binding.endedAt ? ` · ${t('trackers.ended')}` : ''}
										</span>
									</div>
									{/* A live binding (not yet ended) can be unbound; a past one is history. */}
									{!binding.endedAt && (
										<Button
											variant="ghost"
											size="icon-sm"
											aria-label={t('trackers.unbind')}
											disabled={unbind.isPending}
											onClick={() => unbind.mutate({ trackerId: binding.trackerId })}
										>
											<Unplug />
										</Button>
									)}
								</li>
							))}
						</ul>
					) : (
						<p className="text-sm text-muted-foreground">{t('trackers.noBindings')}</p>
					)}
				</div>
			</DialogContent>
		</Dialog>
	)
}
