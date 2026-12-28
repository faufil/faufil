import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

// Shared by the Operation and Organization invitation pages: an invited account with
// no password yet gets one here.
const completeAccountSchema = z.object({
	name: z.string().min(1),
	newPassword: z.string().min(8),
})
type CompleteAccountInput = z.infer<typeof completeAccountSchema>

// The invitation email's link carries `#code=…`, the secret that proves the
// person opening the page received that email. Null when the page was opened without it.
export function readInvitationCode(): string | null {
	return new URLSearchParams(window.location.hash.slice(1)).get('code')
}

export function CompleteShellAccountForm({
	idPrefix,
	returnTo,
	complete,
}: {
	idPrefix: string
	returnTo: string
	complete: (input: CompleteAccountInput) => Promise<void>
}) {
	const { t } = useTranslation()
	const [done, setDone] = useState(false)
	const [serverError, setServerError] = useState<string | null>(null)
	const {
		register,
		handleSubmit,
		formState: { errors, isSubmitting },
	} = useForm<CompleteAccountInput>({ resolver: zodResolver(completeAccountSchema) })

	async function onSubmit(input: CompleteAccountInput) {
		setServerError(null)
		try {
			await complete(input)
			setDone(true)
		} catch {
			setServerError(t('invitations.completeAccountError'))
		}
	}

	if (done) {
		return (
			<div className="flex flex-col gap-4">
				<p className="text-sm text-muted-foreground">{t('invitations.accountReady')}</p>
				<Button asChild className="w-full">
					<Link to="/login" search={{ returnTo }}>
						{t('invitations.goToLogin')}
					</Link>
				</Button>
			</div>
		)
	}

	return (
		<form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
			<p className="text-sm text-muted-foreground">{t('invitations.completeAccountHint')}</p>
			<FormField
				id={`${idPrefix}-name`}
				label={t('invitations.shellAccountName')}
				error={errors.name?.message}
			>
				<Input id={`${idPrefix}-name`} {...register('name')} />
			</FormField>
			<FormField
				id={`${idPrefix}-password`}
				label={t('auth.newPassword')}
				error={errors.newPassword?.message}
			>
				<Input
					id={`${idPrefix}-password`}
					type="password"
					autoComplete="new-password"
					{...register('newPassword')}
				/>
			</FormField>
			{serverError && <p className="text-sm text-destructive">{serverError}</p>}
			<Button type="submit" disabled={isSubmitting} className="w-full">
				{t('invitations.completeAccountSubmit')}
			</Button>
		</form>
	)
}
