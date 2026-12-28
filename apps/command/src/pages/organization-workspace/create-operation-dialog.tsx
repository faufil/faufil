import { type OperationType, createOperationInputSchema } from '@faufil/domain'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { CreateEntityDialog } from '@/components/create-entity-dialog'
import { FormField } from '@/components/form-field'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { useCreateEntityDialog } from '@/hooks/use-create-entity-dialog'
import { useTRPC } from '@/lib/trpc'

import { useRefreshOperationList } from './operation-access'
import { type TrialBlocker, useTrialGate } from './trial-gate'

export function CreateOperationDialog({
	organizationId,
	disabled,
	type = 'REAL',
	triggerLabel,
	triggerVariant,
	onCreated,
	trialBlocker,
}: {
	organizationId: string
	disabled: boolean
	type?: OperationType
	triggerLabel?: string
	triggerVariant?: 'default' | 'outline'
	onCreated: () => void
	trialBlocker?: TrialBlocker | null
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const refreshOperationList = useRefreshOperationList(organizationId)
	const trialGate = useTrialGate(organizationId, trialBlocker)

	const createOperation = useMutation(
		trpc.operation.create.mutationOptions({
			onSuccess: () => {
				onCreated()
				return refreshOperationList()
			},
			onError: trialGate.onCreateError,
		}),
	)

	const { open, setOpen, register, errors, isSubmitting, onSubmit } = useCreateEntityDialog({
		schema: createOperationInputSchema,
		defaultValues: {
			owningOrganizationId: organizationId,
			type,
			defaultTeamName: t('teams.defaultName'),
			// The Asset Status vocabulary is no longer passed at
			// create; it's copied from the owning Organization's asset_status_templates
			// in operation.create (edited via the org template editor).
		},
		mutation: createOperation,
		...trialGate.formDialog,
	})
	// Two triggers share this dialog on the page: ids must not collide.
	const id = `${type.toLowerCase()}-operation`

	return (
		<>
			<CreateEntityDialog
				open={open}
				onOpenChange={setOpen}
				label={t('operations.create')}
				triggerLabel={triggerLabel}
				triggerVariant={triggerVariant}
				isSubmitting={isSubmitting}
				onSubmit={onSubmit}
				triggerDisabled={disabled}
			>
				<input type="hidden" {...register('owningOrganizationId')} />
				<input type="hidden" {...register('defaultTeamName')} />
				<FormField id={`${id}-name`} label={t('operations.name')} error={errors.name?.message}>
					<Input id={`${id}-name`} {...register('name')} />
				</FormField>
				<FormField id={`${id}-type`} label={t('operations.type')}>
					<Select id={`${id}-type`} {...register('type')}>
						<option value={'REAL' satisfies OperationType}>{t('operations.typeReal')}</option>
						<option value={'TRAINING' satisfies OperationType}>
							{t('operations.typeTraining')}
						</option>
					</Select>
				</FormField>
			</CreateEntityDialog>
			{trialGate.blockedDialog}
		</>
	)
}
