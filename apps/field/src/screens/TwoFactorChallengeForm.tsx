import { thrownAsTransportFailure } from '@faufil/domain'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ActivityIndicator, TouchableOpacity } from 'react-native'

import { Text, TextInput } from '../components/Text'
import { useAuthErrorMessage } from '../hooks/useAuthErrorMessage'
import { useAuthClient } from '../lib/auth-client'
import { setMagicLinkTwoFactorPending } from '../lib/magic-link-two-factor'
import { useTheme } from '../theme'
import { useLoginStyles } from './login-styles'
import { useTwoFactorCode } from './useTwoFactorCode'

// Mirrors App Coordination's login-two-factor-form.tsx. On success `useSession()` navigates.
export function TwoFactorChallengeForm() {
	const styles = useLoginStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const authClient = useAuthClient()
	const authErrorMessage = useAuthErrorMessage()
	const { code, setCode, useBackupCode, keyboardType, error, setError, switchCodeKind } =
		useTwoFactorCode()
	const [submitting, setSubmitting] = useState(false)

	async function handleSubmit() {
		setSubmitting(true)
		setError(null)
		// As PasswordForm: uncaught, a rejection left the button spinning.
		const request = useBackupCode
			? authClient.twoFactor.verifyBackupCode({ code })
			: authClient.twoFactor.verifyTotp({ code })
		const result = await request.catch((thrown: unknown) => ({
			data: null,
			error: thrownAsTransportFailure(thrown),
		}))
		setSubmitting(false)
		if (!result.error) return setMagicLinkTwoFactorPending(false)
		// Never Better Auth's English message. An expired request isn't a wrong code.
		setError(authErrorMessage(result.error, 'auth.twoFactorChallengeInvalidCode'))
	}

	return (
		<>
			<Text style={styles.hint}>
				{useBackupCode
					? t('auth.twoFactorChallengeBackupCodeHint')
					: t('auth.twoFactorChallengeTotpHint')}
			</Text>
			<TextInput
				style={styles.input}
				placeholder={t('auth.twoFactorChallengeCode')}
				placeholderTextColor={colors.mutedForeground}
				accessibilityLabel={t('auth.twoFactorChallengeCode')}
				autoCapitalize="none"
				keyboardType={keyboardType}
				autoComplete="one-time-code"
				value={code}
				onChangeText={setCode}
			/>
			{error ? <Text style={styles.error}>{error}</Text> : null}
			<TouchableOpacity
				style={[styles.button, !submitting && !code && styles.buttonDisabled]}
				onPress={handleSubmit}
				disabled={submitting || !code}
				accessibilityRole="button"
				accessibilityLabel={t('auth.twoFactorChallengeSubmit')}
			>
				{submitting ? (
					<ActivityIndicator color={colors.primaryForeground} />
				) : (
					<Text style={styles.buttonText}>{t('auth.twoFactorChallengeSubmit')}</Text>
				)}
			</TouchableOpacity>
			<TouchableOpacity style={styles.linkTarget} onPress={switchCodeKind}>
				<Text style={styles.toggleLink}>
					{useBackupCode
						? t('auth.twoFactorChallengeUseTotp')
						: t('auth.twoFactorChallengeUseBackupCode')}
				</Text>
			</TouchableOpacity>
		</>
	)
}
