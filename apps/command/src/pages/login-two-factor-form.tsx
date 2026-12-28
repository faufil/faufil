import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { authClient } from '@/lib/auth-client'
import { authErrorText, settleAuthCall } from '@/lib/auth-error'
import { liveOAuthRequest, oauthQueryBody } from '@/lib/oauth-request'
import { useFinishLogin } from './use-finish-login'

// `/login?twoFactor=1` opens the code step directly, after a magic link.
// TanStack Router reads `1` as a number, so coerced to a string and compared with '1'.
export const loginSearchSchema = z.object({
	returnTo: z.string().optional(),
	twoFactor: z.coerce.string().optional(),
})

const codeSchema = z.object({ code: z.string().min(1) })
type CodeInput = z.infer<typeof codeSchema>

// The pending challenge is missing or past its 10 minutes: the code was never checked.
const EXPIRED_CHALLENGE = 'INVALID_TWO_FACTOR_COOKIE'

export function TwoFactorChallengeForm({ onExpired }: { onExpired?: () => void }) {
	const { t } = useTranslation()
	const finishLogin = useFinishLogin()
	const [useBackupCode, setUseBackupCode] = useState(false)
	const [serverError, setServerError] = useState<string | null>(null)
	const {
		register,
		handleSubmit,
		formState: { errors, isSubmitting },
	} = useForm<CodeInput>({ resolver: zodResolver(codeSchema) })

	async function onSubmit(input: CodeInput) {
		setServerError(null)
		const body = { code: input.code, ...oauthQueryBody() }
		const { error } = await settleAuthCall(
			useBackupCode
				? authClient.twoFactor.verifyBackupCode(body)
				: authClient.twoFactor.verifyTotp(body),
		)
		if (error) {
			if (onExpired && 'code' in error && error.code === EXPIRED_CHALLENGE) return onExpired()
			setServerError(authErrorText(error, t, 'auth.twoFactorChallengeInvalidCode'))
			return
		}
		await finishLogin({ oauthRequestGoesOn: liveOAuthRequest() !== null })
	}

	return (
		<form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
			<p className="text-sm text-muted-foreground">
				{useBackupCode
					? t('auth.twoFactorChallengeBackupCodeHint')
					: t('auth.twoFactorChallengeTotpHint')}
			</p>
			<FormField
				id="two-factor-code"
				label={t('auth.twoFactorChallengeCode')}
				error={errors.code ? t('auth.twoFactorChallengeCodeRequired') : undefined}
			>
				<Input id="two-factor-code" autoComplete="one-time-code" {...register('code')} />
			</FormField>
			{serverError && (
				<p role="alert" className="text-sm text-destructive">
					{serverError}
				</p>
			)}
			<Button type="submit" disabled={isSubmitting} className="w-full">
				{t('auth.twoFactorChallengeSubmit')}
			</Button>
			<Button
				type="button"
				variant="link"
				onClick={() => setUseBackupCode((current) => !current)}
				className="h-auto self-start px-0"
			>
				{useBackupCode
					? t('auth.twoFactorChallengeUseTotp')
					: t('auth.twoFactorChallengeUseBackupCode')}
			</Button>
		</form>
	)
}
