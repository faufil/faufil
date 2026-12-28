import { type CreateFirstAdminInput, createFirstAdminInputSchema } from '@faufil/domain'
import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { ActivityStepScreen, useCreationSteps } from '@/components/activity-step'
import { AuthLayout } from '@/components/auth-layout'
import { Button } from '@/components/ui/button'
import { authClient } from '@/lib/auth-client'
import { trpcClient } from '@/lib/trpc'
import { SetupFields } from './setup-fields'

const PASSWORD_MIN_LENGTH = createFirstAdminInputSchema.shape.password.minLength ?? 8

// A refusal about a step-1 field goes back to that field.
const FIELD_ERRORS = {
	EMAIL_TAKEN: { field: 'email', key: 'orgInvite.errorEmailTaken' },
	TAG_TAKEN: { field: 'organizationTag', key: 'orgInvite.errorTagTaken' },
	SETUP_TOKEN_INVALID: { field: 'setupToken', key: 'setup.errorToken' },
} as const

function fieldErrorOf(error: unknown) {
	const code = error instanceof Error ? error.message : ''
	return code in FIELD_ERRORS ? FIELD_ERRORS[code as keyof typeof FIELD_ERRORS] : undefined
}

// The link the API prints at startup carries the token in the fragment
// (`/setup#token=…`), which the browser never sends to a server.
export function setupTokenFromHash(hash: string): string {
	return new URLSearchParams(hash.replace(/^#/, '')).get('token') ?? ''
}

// The self-hosted first-run wizard. The route guard opens it only
// while the instance has no account. Its second step is the Activity.
export function SetupPage() {
	const { t } = useTranslation()
	const navigate = useNavigate()
	const steps = useCreationSteps()
	const [serverError, setServerError] = useState<string | null>(null)
	const { register, handleSubmit, setError, setFocus, formState } = useForm<CreateFirstAdminInput>({
		resolver: zodResolver(createFirstAdminInputSchema),
		defaultValues: { setupToken: setupTokenFromHash(window.location.hash) },
	})

	async function onSubmit(input: CreateFirstAdminInput) {
		setServerError(null)
		try {
			await trpcClient.setup.createFirstAdmin.mutate({
				...input,
				activity: steps.activity,
				locale: steps.locale,
			})
		} catch (error) {
			const refused = fieldErrorOf(error)
			if (!refused) return setServerError(t('orgInvite.errorGeneric'))
			setError(refused.field, { type: 'server', message: refused.key })
			return steps.goTo(1, () => setFocus(refused.field))
		}
		// The account exists from here on: any sign-in failure, returned or thrown,
		// leads to the login screen, never back to a form that can no longer succeed.
		const signedIn = await authClient.signIn
			.email({ email: input.email, password: input.password })
			.then(({ error }) => !error)
			.catch(() => false)
		await navigate({ to: signedIn ? '/' : '/login' })
	}

	if (steps.step === 2) {
		return (
			<ActivityStepScreen
				steps={steps}
				onSubmit={handleSubmit(onSubmit)}
				isSubmitting={formState.isSubmitting}
				serverError={serverError}
			/>
		)
	}

	return (
		<AuthLayout
			title={t('setup.title')}
			stepLabel={t('activityStep.step', { step: 1 })}
			titleRef={steps.titleRef}
			subtitle={<p className="text-sm text-muted-foreground">{t('setup.subtitle')}</p>}
		>
			<form className="flex flex-col gap-6" onSubmit={handleSubmit(() => steps.goTo(2))} noValidate>
				<SetupFields
					register={register}
					errors={formState.errors}
					passwordMinLength={PASSWORD_MIN_LENGTH}
				/>
				<div className="flex flex-col gap-2">
					<Button type="submit" className="w-full">
						{t('activityStep.next')}
					</Button>
					<p className="text-center text-xs text-muted-foreground">{t('setup.onlyOnce')}</p>
				</div>
			</form>
		</AuthLayout>
	)
}
