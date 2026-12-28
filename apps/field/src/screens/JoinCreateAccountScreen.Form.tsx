import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ActivityIndicator, TouchableOpacity } from 'react-native'
import { Text, TextInput } from '../components/Text'

import { EMAIL_INPUT_PROPS } from '../lib/email-input'
import type { EntryError } from '../lib/entry-error'
import {
	classifyEntryError,
	entryErrorMessageKey,
	offersRetry,
	readErrorCode,
} from '../lib/entry-error'
import { useServerProfile } from '../lib/server-profile'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const useJoinFormStyles = themedStyles((colors) => ({
	error: { color: colors.dangerText, textAlign: 'center', fontSize: fontSize.sm },
	backLink: {
		color: colors.mutedForeground,
		textAlign: 'center',
		fontSize: fontSize.sm,
		textDecorationLine: 'underline',
		marginTop: spacing[2],
	},
}))

// The classified magic-link failure. A timed-out verification (offline)
// is the one family worth retrying: nothing is known to have reached the server.
export function MagicLinkErrorNotice({
	error,
	onRetry,
}: {
	error: EntryError
	onRetry?: () => void
}) {
	const joinFormStyles = useJoinFormStyles()
	const { t } = useTranslation()
	return (
		<>
			<Text style={joinFormStyles.error}>{t(entryErrorMessageKey(error))}</Text>
			{offersRetry(error) ? (
				<TouchableOpacity
					onPress={onRetry}
					accessibilityRole="button"
					accessibilityLabel={t('field.entryError.retry')}
				>
					<Text style={joinFormStyles.backLink}>{t('field.entryError.retry')}</Text>
				</TouchableOpacity>
			) : null}
		</>
	)
}

// Passwordless account creation: name + email, then the server emails
// a magic link. Once sent, the form gives way to the "check your inbox" line.
export function JoinCreateAccountForm({ joinLinkId }: { joinLinkId: string }) {
	const joinFormStyles = useJoinFormStyles()
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const { profile } = useServerProfile()

	const [name, setName] = useState('')
	const [email, setEmail] = useState('')
	const [sending, setSending] = useState(false)
	const [sent, setSent] = useState(false)
	const [error, setError] = useState<string | null>(null)

	async function handleSubmit() {
		setSending(true)
		setError(null)
		try {
			const res = await fetch(`${profile.apiUrl}/api/join-account/request`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ joinLinkId, email: email.trim(), name: name.trim() }),
			})
			if (!res.ok) {
				// The server already distinguishes invalid email, missing name,
				// dead link, closed Operation and rate limiting. All of it used to be
				// flattened into one message, so a rate-limited tester read "erreur" and
				// retried immediately, deepening the limit.
				const code = await readErrorCode(res)
				setError(t(entryErrorMessageKey(classifyEntryError({ status: res.status, code }))))
				return
			}
			setSent(true)
		} catch (thrown) {
			// A rejection here means the request never landed — a transport failure, not
			// a rejected submission.
			setError(t(entryErrorMessageKey(classifyEntryError({ error: thrown }))))
		} finally {
			setSending(false)
		}
	}

	if (sent) {
		return <Text style={styles.sent}>{t('field.joinCreateAccount.sent')}</Text>
	}

	const canSubmit = name.trim().length > 0 && EMAIL_PATTERN.test(email.trim())

	return (
		<>
			<TextInput
				style={styles.input}
				placeholder={t('field.joinCreateAccount.nameLabel')}
				placeholderTextColor={colors.mutedForeground}
				accessibilityLabel={t('field.joinCreateAccount.nameLabel')}
				value={name}
				onChangeText={setName}
			/>
			<Text style={styles.hint}>{t('field.joinCreateAccount.nameHelp')}</Text>
			<TextInput
				style={styles.input}
				placeholder={t('field.joinCreateAccount.emailLabel')}
				placeholderTextColor={colors.mutedForeground}
				accessibilityLabel={t('field.joinCreateAccount.emailLabel')}
				{...EMAIL_INPUT_PROPS}
				value={email}
				onChangeText={setEmail}
			/>
			{error ? <Text style={joinFormStyles.error}>{error}</Text> : null}
			<TouchableOpacity
				style={[styles.button, !sending && !canSubmit && styles.buttonDisabled]}
				onPress={handleSubmit}
				disabled={sending || !canSubmit}
				accessibilityRole="button"
				accessibilityLabel={t('field.joinCreateAccount.submit')}
			>
				{sending ? (
					<ActivityIndicator color={colors.primaryForeground} />
				) : (
					<Text style={styles.buttonText}>{t('field.joinCreateAccount.submit')}</Text>
				)}
			</TouchableOpacity>
		</>
	)
}

const useStyles = themedStyles((colors) => ({
	input: {
		borderWidth: 1,
		// Meaningful boundary (input field); see LoginScreen's `input` style.
		borderColor: colors.inputBorder,
		borderRadius: radius.md,
		padding: spacing[3],
		fontSize: fontSize.base,
		color: colors.foreground,
		backgroundColor: colors.background,
	},
	button: {
		backgroundColor: colors.primary,
		borderRadius: radius.md,
		padding: spacing[4] - 2,
		alignItems: 'center',
		marginTop: spacing[2],
	},
	// Warm[500], not warm[300]; see LoginScreen's `buttonDisabled` comment.
	buttonDisabled: { backgroundColor: colors.disabledFill },
	buttonText: {
		color: colors.primaryForeground,
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
	},
	hint: { color: colors.mutedForeground, fontSize: fontSize.sm, marginTop: -spacing[1] },
	sent: {
		color: colors.mutedForeground,
		textAlign: 'center',
		fontSize: fontSize.sm,
		marginTop: spacing[2],
	},
}))
