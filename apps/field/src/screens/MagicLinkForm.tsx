import { MAGIC_LINK_FIELD_CLIENT, thrownAsTransportFailure } from '@faufil/domain'
import { type MutableRefObject, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ActivityIndicator, TouchableOpacity } from 'react-native'

import { Text, TextInput } from '../components/Text'
import { useAuthErrorMessage } from '../hooks/useAuthErrorMessage'
import { useAuthClient } from '../lib/auth-client'
import { EMAIL_INPUT_PROPS } from '../lib/email-input'
import { useTheme } from '../theme'
import type { LoginCredentialsDraft } from './LoginScreen'
import { useLoginStyles } from './login-styles'

// A new link never leaves less than a minute after the last one.
export const MAGIC_LINK_RESEND_COOLDOWN_MS = 60_000

// A link sent while unreachable, or refused, says so. Once sent:
// the address, « Renvoyer le lien » after a minute, « Changer d'adresse ». The email lives
// in the shared draft, so it survives a switch to « Mot de passe » and back.
export function MagicLinkForm({
	disabled,
	draftRef,
}: {
	disabled: boolean
	draftRef: MutableRefObject<LoginCredentialsDraft>
}) {
	const styles = useLoginStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const authClient = useAuthClient()
	const authErrorMessage = useAuthErrorMessage()
	const [email, setEmail] = useState(draftRef.current.email)
	const [sending, setSending] = useState(false)
	const [sent, setSent] = useState(false)
	const [now, setNow] = useState(Date.now)
	const [error, setError] = useState<string | null>(null)
	// Read from the shared draft: no way round the cooldown by switching mode or address.
	const [sentAt, setSentAt] = useState(draftRef.current.magicLinkSentAt ?? null)
	const coolingDown = sentAt !== null && now - sentAt < MAGIC_LINK_RESEND_COOLDOWN_MS

	useEffect(() => {
		if (!coolingDown || sentAt === null) return
		const left = sentAt + MAGIC_LINK_RESEND_COOLDOWN_MS - Date.now()
		const timer = setTimeout(() => setNow(Date.now()), left)
		return () => clearTimeout(timer)
	}, [coolingDown, sentAt])

	function handleEmailChange(value: string) {
		setEmail(value)
		draftRef.current.email = value
	}

	async function handleSend() {
		setSending(true)
		setError(null)
		// Makes packages/db/src/auth.ts's `sendMagicLink` send a `faufil://verify` link.
		const result = await authClient.signIn
			.magicLink({ email, metadata: { client: MAGIC_LINK_FIELD_CLIENT } })
			.catch((thrown: unknown) => ({ data: null, error: thrownAsTransportFailure(thrown) }))
		setSending(false)
		if (result.error) {
			setError(authErrorMessage(result.error, 'auth.requestFailed'))
			return
		}
		const at = Date.now()
		draftRef.current.magicLinkSentAt = at
		setSentAt(at)
		setNow(at)
		setSent(true)
	}

	const sendBlocked = !email || disabled || coolingDown
	const sendLabel = sent ? t('auth.magicLinkResend') : t('auth.magicLinkSubmit')
	const labelOff = sendBlocked && styles.buttonSecondaryTextDisabled
	return (
		<>
			{sent ? (
				<>
					<Text style={styles.magicLinkSent}>{t('auth.magicLinkSent')}</Text>
					<Text style={styles.magicLinkSent}>{t('auth.magicLinkSentToAddress', { email })}</Text>
				</>
			) : (
				<TextInput
					style={styles.input}
					placeholder={t('auth.email')}
					placeholderTextColor={colors.mutedForeground}
					accessibilityLabel={t('auth.email')}
					{...EMAIL_INPUT_PROPS}
					value={email}
					onChangeText={handleEmailChange}
				/>
			)}
			{error ? <Text style={styles.error}>{error}</Text> : null}
			<TouchableOpacity
				style={[
					styles.buttonSecondary,
					// Muted only while its label shows.
					!sending && sendBlocked && styles.buttonDisabledOnSecondary,
				]}
				onPress={handleSend}
				disabled={sending || sendBlocked}
				accessibilityRole="button"
				accessibilityLabel={sendLabel}
			>
				{sending ? (
					<ActivityIndicator color={colors.primary} />
				) : (
					<Text style={[styles.buttonSecondaryText, labelOff]}>{sendLabel}</Text>
				)}
			</TouchableOpacity>
			{coolingDown ? <Text style={styles.hint}>{t('auth.magicLinkResendCooldown')}</Text> : null}
			{sent ? (
				<TouchableOpacity
					style={styles.linkTarget}
					onPress={() => setSent(false)}
					accessibilityRole="button"
					accessibilityLabel={t('auth.magicLinkChangeEmail')}
				>
					<Text style={styles.forgotPasswordLink}>{t('auth.magicLinkChangeEmail')}</Text>
				</TouchableOpacity>
			) : null}
		</>
	)
}
