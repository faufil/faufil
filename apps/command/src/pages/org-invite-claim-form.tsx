import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { ActivityStepScreen, useCreationSteps } from '@/components/activity-step'
import { AuthLayout } from '@/components/auth-layout'
import { Button } from '@/components/ui/button'
import { analytics } from '@/lib/analytics'
import { ORGANIZATION_CREATED_ACTION } from '@/lib/analytics-events'
import { authClient } from '@/lib/auth-client'
import { acceptOrgInvite } from '@/lib/org-invite-api'
import { trpcClient } from '@/lib/trpc'
import { uploadImage } from '@/lib/upload'
import { ClaimFields } from './org-invite-claim-fields'
import {
	type OrgInviteFormInput,
	arriveAfterOrgInviteClaim,
	orgInviteErrorField,
	orgInviteErrorKey,
	orgInviteFormSchema,
} from './org-invite-form'

// « Créer votre compte », then the Activity the Organization starts with.
// Both steps go to the server together, in the language of the interface.
export function ClaimForm({
	inviteId,
	email,
	isTrial,
}: {
	inviteId: string
	email: string
	isTrial: boolean
}) {
	const { t } = useTranslation()
	const navigate = useNavigate()
	const steps = useCreationSteps()
	const [serverError, setServerError] = useState<string | null>(null)
	const [emailError, setEmailError] = useState<string>()
	const [logo, setLogo] = useState<File | null>(null)
	const schema = useMemo(() => orgInviteFormSchema(isTrial), [isTrial])
	const { register, handleSubmit, setError, setFocus, formState } = useForm<OrgInviteFormInput>({
		resolver: zodResolver(schema),
	})

	const accept = useMutation({
		mutationFn: (input: OrgInviteFormInput) =>
			acceptOrgInvite(inviteId, { ...input, activity: steps.activity, locale: steps.locale }),
	})

	function refuse(error: unknown) {
		const key = orgInviteErrorKey(error)
		const field = orgInviteErrorField(error)
		if (field === 'email') {
			setEmailError(t(key))
			steps.goTo(1, () => document.getElementById('org-invite-email')?.focus())
		} else if (field) {
			setError(field, { type: 'server', message: key })
			steps.goTo(1, () => setFocus(field))
		} else {
			setServerError(t(key))
		}
	}

	async function onSubmit(input: OrgInviteFormInput) {
		setServerError(null)
		setEmailError(undefined)
		let organizationId: string
		try {
			;({ organizationId } = await accept.mutateAsync(input))
		} catch (error) {
			refuse(error)
			return
		}
		analytics.trackAction(ORGANIZATION_CREATED_ACTION)
		// The account exists from here on: whatever fails next leads into the app or
		// to the login screen, never back to a form that can no longer succeed.
		const arrival = await arriveAfterOrgInviteClaim({
			signIn: () =>
				authClient.signIn.email({ email, password: input.password }).then(({ error }) => !error),
			logo,
			uploadLogo: uploadImage,
			saveLogo: (logoUrl) => trpcClient.organization.update.mutate({ id: organizationId, logoUrl }),
		})
		if (arrival === 'signInFailed') {
			await navigate({ to: '/login' })
			return
		}
		if (arrival === 'arrivedWithoutLogo') toast(t('orgInvite.logoFailed'))
		await navigate({ to: '/' })
	}

	if (steps.step === 2) {
		return (
			<ActivityStepScreen
				steps={steps}
				onSubmit={handleSubmit(onSubmit)}
				isSubmitting={formState.isSubmitting || accept.isPending}
				serverError={serverError}
			/>
		)
	}

	return (
		<AuthLayout
			title={t('orgInvite.title')}
			stepLabel={t('activityStep.step', { step: 1 })}
			titleRef={steps.titleRef}
		>
			<form className="flex flex-col gap-5" onSubmit={handleSubmit(() => steps.goTo(2))} noValidate>
				<ClaimFields
					email={email}
					emailError={emailError}
					isTrial={isTrial}
					logo={logo}
					onLogoChange={setLogo}
					register={register}
					errors={formState.errors}
				/>
				<Button type="submit" size="lg" className="w-full">
					{t('orgInvite.submit')}
				</Button>
			</form>
		</AuthLayout>
	)
}
