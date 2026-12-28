import { zodResolver } from '@hookform/resolvers/zod'
import { Link, getRouteApi, useNavigate } from '@tanstack/react-router'
import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { AuthLayout } from '@/components/auth-layout'
import { FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { authClient } from '@/lib/auth-client'
import {
	RESET_PASSWORD_MIN_LENGTH,
	type ResetPasswordFormInput,
	resetPasswordFormSchema,
	resolveResetPasswordCopy,
	resolveResetPasswordEmailField,
	resolveResetPasswordErrorKey,
	shouldOfferResetPasswordRecovery,
} from '@/pages/reset-password-page-helpers'

const routeApi = getRouteApi('/reset-password')
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one form whose three states (no token, sign-in failed, form) render in the same layout
export function ResetPasswordPage() {
	const { t } = useTranslation()
	const navigate = useNavigate()
	const { token, context, organizationName, email: emailFromUrl } = routeApi.useSearch()
	const { titleKey, submitKey, successKey, invalidTokenKey } = resolveResetPasswordCopy(context)
	const { defaultEmail, emailReadOnly } = resolveResetPasswordEmailField(emailFromUrl)
	const [serverError, setServerError] = useState<string | null>(null)
	const [serverErrorCode, setServerErrorCode] = useState<string | undefined>(undefined)
	const offerRecovery = shouldOfferResetPasswordRecovery(Boolean(token), serverErrorCode)
	// A safety net only: the happy path signs the user straight in (see onSubmit) and
	// navigates away without ever rendering this state.
	const [signInFailed, setSignInFailed] = useState(false)
	const [showPassword, setShowPassword] = useState(false)
	const {
		register,
		handleSubmit,
		formState: { errors, isSubmitting },
	} = useForm<ResetPasswordFormInput>({
		resolver: zodResolver(resetPasswordFormSchema),
		defaultValues: { email: defaultEmail },
	})

	async function onSubmit(input: ResetPasswordFormInput) {
		if (!token) return
		setServerError(null)
		setServerErrorCode(undefined)
		const { error } = await authClient.resetPassword({ newPassword: input.newPassword, token })
		if (error) {
			setServerError(
				t(resolveResetPasswordErrorKey(error, context), { min: RESET_PASSWORD_MIN_LENGTH }),
			)
			setServerErrorCode(error.code)
			return
		}
		// Better Auth's `/reset-password` never establishes a session (and never
		// returns the account's email) — sign in explicitly right after, so the
		// person never has to retype what they just entered. `input.email`
		// itself comes from the URL whenever it's known, not from typing.
		const { error: signInError } = await authClient.signIn.email({
			email: input.email,
			password: input.newPassword,
		})
		if (signInError) {
			setSignInFailed(true)
			return
		}
		await navigate({ to: '/' })
	}

	return (
		<AuthLayout
			title={t(titleKey)}
			subtitle={
				organizationName ? (
					<p className="text-sm text-muted-foreground">{organizationName}</p>
				) : null
			}
		>
			{!token ? (
				<div className="flex flex-col gap-4">
					<p className="text-sm text-destructive">{t(invalidTokenKey)}</p>
					<Button asChild variant="outline" className="w-full">
						<Link to="/login">{t('auth.backToLogin')}</Link>
					</Button>
				</div>
			) : signInFailed ? (
				<div className="flex flex-col gap-4">
					<p className="text-sm text-muted-foreground">{t(successKey)}</p>
					<Button asChild className="w-full">
						<Link to="/login">{t('auth.backToLogin')}</Link>
					</Button>
				</div>
			) : (
				<form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
					<FormField
						id="email"
						label={t('auth.email')}
						error={errors.email ? t('auth.invalidEmail') : undefined}
					>
						<Input
							id="email"
							type="email"
							autoComplete="email"
							readOnly={emailReadOnly}
							className={emailReadOnly ? 'bg-muted/50 text-muted-foreground' : undefined}
							{...register('email')}
						/>
					</FormField>
					<FormField
						id="new-password"
						label={t('auth.newPassword')}
						error={
							errors.newPassword
								? t('auth.passwordTooShort', { min: RESET_PASSWORD_MIN_LENGTH })
								: undefined
						}
					>
						<div className="relative">
							<Input
								id="new-password"
								type={showPassword ? 'text' : 'password'}
								autoComplete="new-password"
								className="pr-8"
								{...register('newPassword')}
							/>
							<Button
								type="button"
								variant="ghost"
								size="icon"
								className="absolute top-1/2 right-0 -translate-y-1/2"
								aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
								onClick={() => setShowPassword((current) => !current)}
							>
								{showPassword ? <EyeOff /> : <Eye />}
							</Button>
						</div>
						{!errors.newPassword && (
							<p className="text-xs text-muted-foreground">
								{t('auth.passwordMinLengthHint', { min: RESET_PASSWORD_MIN_LENGTH })}
							</p>
						)}
					</FormField>
					<FormField
						id="confirm-password"
						label={t('auth.newPasswordConfirm')}
						error={errors.confirmPassword ? t('auth.confirmPasswordError') : undefined}
					>
						<Input
							id="confirm-password"
							type={showPassword ? 'text' : 'password'}
							autoComplete="new-password"
							{...register('confirmPassword')}
						/>
					</FormField>
					{serverError && (
						<div className="flex flex-col gap-1">
							<p className="text-sm text-destructive">{serverError}</p>
							{offerRecovery && (
								<Button asChild variant="link" className="h-auto self-start px-0">
									<Link to="/login">{t('auth.backToLogin')}</Link>
								</Button>
							)}
						</div>
					)}
					<Button type="submit" disabled={isSubmitting} className="w-full">
						{t(submitKey)}
					</Button>
				</form>
			)}
		</AuthLayout>
	)
}
