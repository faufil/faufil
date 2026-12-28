import { createTeamInputSchema, updateTeamInputSchema } from '@faufil/domain'
import { useMutation } from '@tanstack/react-query'
import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'

import { CreateEntityDialog } from '@/components/create-entity-dialog'
import { EntityFormDialog } from '@/components/entity-form-dialog'
import { FormField } from '@/components/form-field'
import type { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useCreateEntityDialog } from '@/hooks/use-create-entity-dialog'
import { useEditEntityDialog } from '@/hooks/use-edit-entity-dialog'
import { useInvalidateOnSuccess } from '@/hooks/use-invalidate-on-success'
import { useTRPC } from '@/lib/trpc'

import type { TeamRow } from './rows'

export function CreateTeamDialog({
	operationId,
	organizationId,
	disabled,
	triggerLabel,
	triggerVariant,
}: {
	operationId: string
	organizationId: string
	disabled: boolean
	triggerLabel?: string
	triggerVariant?: ComponentProps<typeof Button>['variant']
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.team.list.queryKey({ operationId }))

	const createTeam = useMutation(trpc.team.create.mutationOptions({ onSuccess: invalidate }))

	const { open, setOpen, register, errors, isSubmitting, onSubmit } = useCreateEntityDialog({
		schema: createTeamInputSchema,
		defaultValues: { operationId, organizationId },
		mutation: createTeam,
	})

	return (
		<CreateEntityDialog
			open={open}
			onOpenChange={setOpen}
			label={t('teams.create')}
			triggerLabel={triggerLabel}
			isSubmitting={isSubmitting}
			onSubmit={onSubmit}
			triggerSize="sm"
			triggerVariant={triggerVariant}
			triggerDisabled={disabled}
		>
			<input type="hidden" {...register('operationId')} />
			<input type="hidden" {...register('organizationId')} />
			<FormField id="team-name" label={t('teams.name')} error={errors.name?.message}>
				<Input id="team-name" {...register('name')} />
			</FormField>
		</CreateEntityDialog>
	)
}

export function EditTeamDialog({
	team,
	operationId,
	onOpenChange,
}: {
	team: TeamRow | null
	operationId: string
	onOpenChange: (open: boolean) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.team.list.queryKey({ operationId }))

	const updateTeam = useMutation(trpc.team.update.mutationOptions({ onSuccess: invalidate }))

	const { register, errors, isSubmitting, onSubmit } = useEditEntityDialog({
		schema: updateTeamInputSchema,
		values: team ? { id: team.id, name: team.name } : undefined,
		onClose: () => onOpenChange(false),
		mutation: updateTeam,
	})

	return (
		<EntityFormDialog
			open={!!team}
			onOpenChange={onOpenChange}
			title={t('teams.editTitle')}
			isSubmitting={isSubmitting}
			onSubmit={onSubmit}
		>
			<input type="hidden" {...register('id')} />
			<FormField id="edit-team-name" label={t('teams.name')} error={errors.name?.message}>
				<Input id="edit-team-name" {...register('name')} />
			</FormField>
		</EntityFormDialog>
	)
}
