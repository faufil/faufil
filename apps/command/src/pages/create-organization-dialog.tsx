import { type CreateOrganizationInput, createOrganizationInputSchema } from '@faufil/domain'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { ActivityPicker, useCreationSteps } from '@/components/activity-step'
import { FormField } from '@/components/form-field'
import { ImageUploadField } from '@/components/image-upload-field'
import { MutationErrorText } from '@/components/mutation-error-text'
import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useTRPC } from '@/lib/trpc'

// self-hosted only. Two steps: the Organization, then its Activity
// (maquette docs/design-refs/2348-activites, planche 04). Both go to the server together.
export function CreateOrganizationDialog() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const [open, setOpen] = useState(false)
	const steps = useCreationSteps()
	const form = useForm<CreateOrganizationInput>({
		resolver: zodResolver(createOrganizationInputSchema),
	})
	const { register, setValue, watch, setFocus, formState } = form
	const errors = formState.errors

	const createOrganization = useMutation(
		trpc.organization.create.mutationOptions({
			onSuccess: () =>
				queryClient.invalidateQueries({ queryKey: trpc.organization.list.queryKey() }),
			meta: { suppressErrorToast: true }, // shown in the dialog below
		}),
	)
	// A tag already taken is shown under its field, any other refusal under the form.
	const error = createOrganization.error
	const tagTaken = error?.message === 'TAG_TAKEN' ? t('organizations.tagTaken') : undefined

	function onOpenChange(next: boolean) {
		setOpen(next)
		if (next) return
		form.reset()
		createOrganization.reset()
		steps.reset()
	}

	const onSubmit = form.handleSubmit(async (input) => {
		try {
			await createOrganization.mutateAsync({
				...input,
				activity: steps.activity,
				locale: steps.locale,
			})
			onOpenChange(false)
		} catch (refusal) {
			if ((refusal as Error | undefined)?.message === 'TAG_TAKEN')
				steps.goTo(1, () => setFocus('tag'))
		}
	})
	const isSubmitting = formState.isSubmitting || createOrganization.isPending
	const title =
		steps.step === 1
			? t('organizations.create')
			: t('activityStep.dialogTitle', { name: watch('name') })

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			{/* Not the primary action: a member of several Organizations should pick one. */}
			<DialogTrigger asChild>
				<Button variant="outline">
					<Plus />
					{t('organizations.create')}
				</Button>
			</DialogTrigger>
			<DialogContent
				className={
					steps.step === 2
						? 'max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-[67.5rem]'
						: undefined
				}
			>
				<DialogHeader className="gap-1">
					<p className="text-sm text-muted-foreground">
						{t('activityStep.step', { step: steps.step })}
					</p>
					<DialogTitle
						ref={steps.titleRef}
						tabIndex={-1}
						className="text-lg leading-snug outline-none"
					>
						{title}
					</DialogTitle>
				</DialogHeader>
				{steps.step === 1 ? (
					<form
						className="flex flex-col gap-4"
						onSubmit={form.handleSubmit(() => steps.goTo(2))}
						noValidate
					>
						<FormField id="name" label={t('organizations.name')} error={errors.name?.message}>
							<Input id="name" {...register('name')} />
						</FormField>
						<FormField
							id="tag"
							label={t('organizations.tag')}
							error={errors.tag?.message ?? tagTaken}
						>
							<Input id="tag" {...register('tag')} />
						</FormField>
						<ImageUploadField
							id="org-logo"
							label={t('organizations.logo')}
							currentUrl={watch('logoUrl')}
							onUploaded={(url) => setValue('logoUrl', url)}
							onRemoved={() => setValue('logoUrl', undefined)}
						/>
						<Button type="submit">{t('activityStep.next')}</Button>
					</form>
				) : (
					<form className="flex flex-col gap-4" onSubmit={onSubmit} noValidate>
						<ActivityPicker
							value={steps.activity}
							onChange={steps.setActivity}
							locale={steps.locale}
						/>
						{!tagTaken && <MutationErrorText error={error} />}
						<DialogFooter className="bg-popover">
							<Button type="button" variant="outline" onClick={() => steps.goTo(1)}>
								{t('activityStep.back')}
							</Button>
							<Button type="submit" disabled={isSubmitting}>
								{t('activityStep.submit')}
							</Button>
						</DialogFooter>
					</form>
				)}
			</DialogContent>
		</Dialog>
	)
}
