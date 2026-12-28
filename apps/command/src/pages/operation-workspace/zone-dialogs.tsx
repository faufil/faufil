import {
	type ZoneGeometry,
	type ZoneKind,
	updateZoneInputSchema,
	zoneKindSchema,
} from '@faufil/domain'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { ConfirmDeleteDialog } from '@/components/confirm-delete-dialog'
import { EntityFormDialog } from '@/components/entity-form-dialog'
import { FormField } from '@/components/form-field'
import type { ZoneTypeRow } from '@/components/type-dialogs'
import { HelpHint } from '@/components/ui/help-hint'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { useEditEntityDialog } from '@/hooks/use-edit-entity-dialog'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'

export type ZoneRow = RouterOutputs['zone']['list'][number]

const zoneDraftSchema = z.object({
	name: z.string().min(1),
	type: zoneKindSchema,
})
type ZoneDraftInput = z.infer<typeof zoneDraftSchema>

// Opened by the map itself once a drawn polygon closes (see operation-map.tsx's
// terra-draw 'finish' handler) — no trigger button, unlike the other Create*Dialogs.
// `zoneTypeId` is already fixed by which panel entry the user clicked to start
// drawing. `type` (interdite/information) stays a form field, but the dialog
// now pre-fills it from the chosen Zone Type's `defaultKind` — still overridable
// per Zone (the same Zone Type can back either kind).
// Canceling (closing without submitting) discards the drawn shape: `onOpenChange(false)`
// is what clears the parent's draft geometry, no mutation ever fires.
export function CreateZoneDialog({
	operationId,
	zoneTypeId,
	zoneTypeName,
	defaultKind,
	draftGeometry,
	onOpenChange,
	onCreated,
}: {
	operationId: string
	zoneTypeId: string | null
	zoneTypeName: string | undefined
	defaultKind: ZoneKind | undefined
	draftGeometry: ZoneGeometry | null
	onOpenChange: (open: boolean) => void
	onCreated: () => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const open = draftGeometry !== null

	const createZone = useMutation(
		trpc.zone.create.mutationOptions({
			onSuccess: () =>
				queryClient.invalidateQueries({ queryKey: trpc.zone.list.queryKey({ operationId }) }),
		}),
	)

	const {
		register,
		handleSubmit,
		reset,
		formState: { errors, isSubmitting },
	} = useForm<ZoneDraftInput>({
		resolver: zodResolver(zoneDraftSchema),
		defaultValues: { type: defaultKind ?? 'information' },
	})

	// A single persistent dialog instance reused every time a polygon closes —
	// react-hook-form only applies defaultValues once at mount, so reset explicitly
	// whenever it (re)opens, same convention as useEditEntityDialog, and
	// seed `type` from the chosen Zone Type's defaultKind (overridable below).
	// biome-ignore lint/correctness/useExhaustiveDependencies: intentionally keyed on `open`/`defaultKind`, see comment above
	useEffect(() => {
		if (open) reset({ type: defaultKind ?? 'information', name: '' })
	}, [open, defaultKind])

	async function onSubmit(input: ZoneDraftInput) {
		if (!draftGeometry || !zoneTypeId) return
		await createZone.mutateAsync({ operationId, geometry: draftGeometry, zoneTypeId, ...input })
		onCreated()
	}

	return (
		<EntityFormDialog
			open={open}
			onOpenChange={onOpenChange}
			title={
				zoneTypeName
					? t('workspace.zone.createTitleWithType', { zoneType: zoneTypeName })
					: t('workspace.zone.createTitle')
			}
			isSubmitting={isSubmitting || createZone.isPending}
			onSubmit={handleSubmit(onSubmit)}
		>
			<FormField id="zone-name" label={t('workspace.zone.name')} error={errors.name?.message}>
				<Input id="zone-name" {...register('name')} />
			</FormField>
			<FormField
				id="zone-kind"
				label={t('workspace.zone.kind')}
				help={<HelpHint term="zone-interdite" />}
			>
				<Select id="zone-kind" {...register('type')}>
					<option value="interdite">{t('workspace.zone.kindOptions.interdite')}</option>
					<option value="information">{t('workspace.zone.kindOptions.information')}</option>
				</Select>
			</FormField>
		</EntityFormDialog>
	)
}

// The volet's own "Modifier" for a Zone: name, kind (genre) and
// zoneTypeId, exactly `zone.update`'s existing three optional fields
// (updateZoneInputSchema) — no contract change. No geometry field: the shape only
// ever edits on the map itself, unchanged by this dialog.
export function EditZoneDialog({
	zone,
	operationId,
	zoneTypes,
	onOpenChange,
}: {
	zone: ZoneRow | null
	operationId: string
	zoneTypes: ZoneTypeRow[]
	onOpenChange: (open: boolean) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	const updateZone = useMutation(
		trpc.zone.update.mutationOptions({
			onSuccess: () =>
				queryClient.invalidateQueries({ queryKey: trpc.zone.list.queryKey({ operationId }) }),
		}),
	)

	const { register, errors, isSubmitting, onSubmit } = useEditEntityDialog({
		schema: updateZoneInputSchema,
		values: zone
			? { id: zone.id, name: zone.name, type: zone.type, zoneTypeId: zone.zoneTypeId }
			: undefined,
		onClose: () => onOpenChange(false),
		mutation: updateZone,
	})

	return (
		<EntityFormDialog
			open={!!zone}
			onOpenChange={onOpenChange}
			title={t('workspace.zone.editTitle')}
			isSubmitting={isSubmitting}
			onSubmit={onSubmit}
		>
			<input type="hidden" {...register('id')} />
			<FormField id="edit-zone-name" label={t('workspace.zone.name')} error={errors.name?.message}>
				<Input id="edit-zone-name" {...register('name')} />
			</FormField>
			<FormField
				id="edit-zone-kind"
				label={t('workspace.zone.kind')}
				help={<HelpHint term="zone-interdite" />}
			>
				<Select id="edit-zone-kind" {...register('type')}>
					<option value="interdite">{t('workspace.zone.kindOptions.interdite')}</option>
					<option value="information">{t('workspace.zone.kindOptions.information')}</option>
				</Select>
			</FormField>
			<FormField id="edit-zone-type" label={t('workspace.zone.zoneTypeLabel')}>
				<Select id="edit-zone-type" {...register('zoneTypeId')}>
					{zoneTypes.map((zoneType) => (
						<option key={zoneType.id} value={zoneType.id}>
							{zoneType.name}
						</option>
					))}
				</Select>
			</FormField>
		</EntityFormDialog>
	)
}

export function DeleteZoneDialog({
	zone,
	operationId,
	onOpenChange,
}: {
	zone: ZoneRow | null
	operationId: string
	onOpenChange: (open: boolean) => void
}) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	const deleteZone = useMutation(
		trpc.zone.delete.mutationOptions({
			onSuccess: () => {
				queryClient.invalidateQueries({ queryKey: trpc.zone.list.queryKey({ operationId }) })
				onOpenChange(false)
			},
		}),
	)

	return (
		<ConfirmDeleteDialog
			open={!!zone}
			onOpenChange={onOpenChange}
			name={zone?.name ?? ''}
			isPending={deleteZone.isPending}
			error={deleteZone.error}
			onConfirm={() => zone && deleteZone.mutate({ id: zone.id })}
		/>
	)
}
