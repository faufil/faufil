import { zodResolver } from '@hookform/resolvers/zod'
import { getRouteApi, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { AuthLayout } from '@/components/auth-layout'
import { FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { authClient } from '@/lib/auth-client'
import { authErrorText, settleAuthCall } from '@/lib/auth-error'
import { liveOAuthRequest, oauthQueryBody } from '@/lib/oauth-request'
import { TwoFactorChallengeForm } from './login-two-factor-form'
import { useFinishLogin } from './use-finish-login'

export { loginSearchSchema } from './login-two-factor-form'

const routeApi = getRouteApi('/login')

const loginSchema = z.object({
	email: z.string().email(),
	password: z.string().min(1),
})
type LoginInput = z.infer<typeof loginSchema>

const emailOnlySchema = z.object({ email: z.string().email() })
type EmailOnlyInput = z.infer<typeof emailOnlySchema>

function PasswordLoginForm({ onTwoFactorRequired }: { onTwoFactorRequired: () => void }) {
	const { t } = useTranslation()
	const finishLogin = useFinishLogin()
	const [serverError, setServerError] = useState<string | null>(null)
	const {
		register,
		handleSubmit,
		formState: { errors, isSubmitting },
	} = useForm<LoginInput>({ resolver: zodResolver(loginSchema) })

	async function onSubmit(input: LoginInput) {
		setServerError(null)
		const { data, error } = await settleAuthCall(
			authClient.signIn.email({ ...input, ...oauthQueryBody() }),
		)
		if (error) {
			setServerError(authErrorText(error, t, 'auth.invalidCredentials'))
			return
		}
		if (data && 'twoFactorRedirect' in data) return onTwoFactorRequired()
		// An Application's request goes on; the auth client follows the address.
		if (data && 'redirect' in data && data.redirect === true) return
		await finishLogin()
	}

	return (
		<form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
			<FormField
				id="email"
				label={t('auth.email')}
				error={errors.email ? t('auth.invalidEmail') : undefined}
			>
				<Input id="email" type="email" autoComplete="email" {...register('email')} />
			</FormField>
			<FormField
				id="password"
				label={t('auth.password')}
				error={errors.password ? t('auth.passwordRequired') : undefined}
			>
				<Input
					id="password"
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
			<Button type="submit" disabled={isSubmitting} className="w-full">
				{t('auth.submit')}
			</Button>
		</form>
	)
}

function ForgotPasswordForm({ onBack }: { onBack: () => void }) {
	const { t } = useTranslation()
	const [sent, setSent] = useState(false)
	const {
		register,
		handleSubmit,
		formState: { errors, isSubmitting },
	} = useForm<EmailOnlyInput>({ resolver: zodResolver(emailOnlySchema) })

	async function onSubmit(input: EmailOnlyInput) {
		// `redirectTo` must be absolute: Better Auth resolves a relative one against the
		// API's own baseURL. The typed address rides along so the reset screen never asks
		// for it again; Better Auth appends `?token=...` with `URLSearchParams.set`.
		const redirectParams = new URLSearchParams({ email: input.email })
		await authClient.requestPasswordReset({
			email: input.email,
			redirectTo: `${window.location.origin}/reset-password?${redirectParams.toString()}`,
		})
		setSent(true)
	}

	if (sent) {
		return (
			<div className="flex flex-col gap-4">
				<p className="text-sm text-muted-foreground">{t('auth.forgotPasswordSent')}</p>
				<Button type="button" variant="outline" onClick={onBack} className="w-full">
					{t('auth.backToLogin')}
				</Button>
			</div>
		)
	}

	return (
		<form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
			<FormField
				id="forgot-email"
				label={t('auth.email')}
				error={errors.email ? t('auth.invalidEmail') : undefined}
			>
				<Input id="forgot-email" type="email" autoComplete="email" {...register('email')} />
			</FormField>
			<Button type="submit" disabled={isSubmitting} className="w-full">
				{t('auth.forgotPasswordSubmit')}
			</Button>
			<Button type="button" variant="ghost" onClick={onBack} className="w-full">
				{t('auth.backToLogin')}
			</Button>
		</form>
	)
}

function PasswordTab() {
	const [mode, setMode] = useState<'password' | 'forgot' | 'two-factor'>('password')

	if (mode === 'forgot') {
		return <ForgotPasswordForm onBack={() => setMode('password')} />
	}

	if (mode === 'two-factor') {
		return <TwoFactorChallengeForm />
	}

	return (
		<div className="flex flex-col gap-2">
			<PasswordLoginForm onTwoFactorRequired={() => setMode('two-factor')} />
			<ForgotPasswordLink onClick={() => setMode('forgot')} />
		</div>
	)
}

// Was a plain `text-muted-foreground` button with no underline, which
// reads as disabled rather than as the active link it is (only 5.4:1 against
// the card, but perceptually flat gray-on-white with no other affordance).
// `variant="link"` is the button component's own established link styling
// (`text-primary underline-offset-4 hover:underline`, `ui/button.tsx`) —
// reusing it here instead of inventing a second convention.
function ForgotPasswordLink({ onClick }: { onClick: () => void }) {
	const { t } = useTranslation()
	return (
		<Button type="button" variant="link" onClick={onClick} className="h-auto self-start px-0">
			{t('auth.forgotPassword')}
		</Button>
	)
}

function MagicLinkTab() {
	const { t } = useTranslation()
	const [sent, setSent] = useState(false)
	const {
		register,
		handleSubmit,
		formState: { errors, isSubmitting },
	} = useForm<EmailOnlyInput>({ resolver: zodResolver(emailOnlySchema) })

	async function onSubmit(input: EmailOnlyInput) {
		// Absolute, for the same reason as in ForgotPasswordForm above.
		await authClient.signIn.magicLink({ email: input.email, callbackURL: window.location.origin })
		setSent(true)
	}

	if (sent) {
		return <p className="text-sm text-muted-foreground">{t('auth.magicLinkSent')}</p>
	}

	return (
		<form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
			<FormField
				id="magic-link-email"
				label={t('auth.email')}
				error={errors.email ? t('auth.invalidEmail') : undefined}
			>
				<Input id="magic-link-email" type="email" autoComplete="email" {...register('email')} />
			</FormField>
			<Button type="submit" disabled={isSubmitting} className="w-full">
				{t('auth.magicLinkSubmit')}
			</Button>
		</form>
	)
}

export function LoginPage() {
	const { t } = useTranslation()
	const navigate = useNavigate()
	const { returnTo, twoFactor } = routeApi.useSearch()
	const [expired, setExpired] = useState(false)

	// The code step after a magic link, whatever the tab. An expired challenge
	// says so and comes back to the sign-in tabs.
	if (twoFactor === '1' && !expired) {
		return (
			<AuthLayout title={t('shell.title')}>
				<TwoFactorChallengeForm
					onExpired={() => {
						setExpired(true)
						void navigate({ to: '/login', search: { returnTo }, replace: true })
					}}
				/>
			</AuthLayout>
		)
	}

	return (
		<AuthLayout title={t('shell.title')}>
			{expired && (
				<p className="mb-4 text-sm text-destructive">{t('auth.twoFactorChallengeExpired')}</p>
			)}
			<Tabs defaultValue="password">
				<TabsList className="mb-4 w-full">
					<TabsTrigger value="password">{t('auth.passwordTab')}</TabsTrigger>
					{/* A magic link would lose an Application's request. */}
					{!liveOAuthRequest() && (
						<TabsTrigger value="magic-link">{t('auth.magicLinkTab')}</TabsTrigger>
					)}
				</TabsList>
				<TabsContent value="password">
					<PasswordTab />
				</TabsContent>
				<TabsContent value="magic-link">
					<MagicLinkTab />
				</TabsContent>
			</Tabs>
		</AuthLayout>
	)
}
