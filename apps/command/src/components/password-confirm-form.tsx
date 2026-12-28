import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

const passwordPromptSchema = z.object({ password: z.string().min(1) })
type PasswordPromptInput = z.infer<typeof passwordPromptSchema>

interface PasswordConfirmFormProps {
	// Does the actual server call and reports back the outcome — this component
	// owns none of the three call sites' distinct requests (enable/disable/
	// regenerate 2FA), only the single-field form asking for the password each
	// one needs first. Returns an error message on failure, `undefined` on
	// success; any side effect success should have (moving to the next step,
	// closing the flow) is the caller's own business, run from inside here.
	onConfirm: (password: string) => Promise<string | undefined>
	submitLabel: string
	// Shown on the submit button instead of `submitLabel` while the request is
	// in flight — optional, defaults to `submitLabel` unchanged.
	busyLabel?: string
	destructive?: boolean
	cancelLabel?: string
	onCancel?: () => void
}

// Extracted from profile-page.tsx, where `passwordPromptSchema` +
// `useForm<PasswordPromptInput>` + this exact field + server-error handling was
// copied identically into `EnableTwoFactorFlow`, `DisableTwoFactorFlow` and
// `RegenerateBackupCodesFlow` — the single most duplicated form in the app.
export function PasswordConfirmForm({
	onConfirm,
	submitLabel,
	busyLabel,
	destructive,
	cancelLabel,
	onCancel,
}: PasswordConfirmFormProps) {
	const { t } = useTranslation()
	const [serverError, setServerError] = useState<string | null>(null)
	const {
		register,
		handleSubmit,
		formState: { errors, isSubmitting },
	} = useForm<PasswordPromptInput>({ resolver: zodResolver(passwordPromptSchema) })

	async function onSubmit(input: PasswordPromptInput) {
		setServerError(null)
		const error = await onConfirm(input.password)
		if (error) setServerError(error)
	}

	return (
		<form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
			<FormField
				id="password-confirm-password"
				label={t('profile.confirmPassword')}
				error={errors.password ? t('auth.passwordRequired') : undefined}
			>
				<Input
					id="password-confirm-password"
					type="password"
					autoComplete="current-password"
					{...register('password')}
				/>
			</FormField>
			{serverError && (
				<p role="alert" className="text-sm text-destructive">
					{serverError}
				</p>
			)}
			<div className="flex gap-2">
				<Button
					type="submit"
					variant={destructive ? 'destructive' : 'default'}
					disabled={isSubmitting}
					className="w-fit"
				>
					{isSubmitting && busyLabel ? busyLabel : submitLabel}
				</Button>
				{onCancel && (
					<Button type="button" variant="ghost" onClick={onCancel} className="w-fit">
						{cancelLabel}
					</Button>
				)}
			</div>
		</form>
	)
}
