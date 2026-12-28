import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ActivityIndicator, ScrollView, TouchableOpacity, View } from 'react-native'
import { Text, TextInput } from '../components/Text'

import { useSafeAreaTopInset } from '../hooks/useSafeAreaTopInset'
import { useAuthClient } from '../lib/auth-client'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'

interface Props {
	// Carried as a prop from RootNavigator (App.tsx), not a route param —
	// this screen is only ever reached via the `https://field.faufil.org/
	// reset-password` link (useResetPasswordDeepLink.ts), which supplies the token.
	token: string
	// Called after a successful reset (once the user taps "Retour à la
	// connexion") — RootNavigator clears its deep-link state on this, which
	// swaps the unauthenticated stack back to Login.
	onDone: () => void
}

// Consistent with apps/command/src/pages/reset-password-page.tsx's web
// equivalent for the same reset token: one new
// password field, `authClient.resetPassword({ newPassword, token })` reused
// as-is (no reimplementation), same `auth.resetPassword*` i18n keys.
export function ResetPasswordScreen({ token, onDone }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const safeAreaTopInset = useSafeAreaTopInset()
	const authClient = useAuthClient()
	const [newPassword, setNewPassword] = useState('')
	const [submitting, setSubmitting] = useState(false)
	const [success, setSuccess] = useState(false)
	const [error, setError] = useState<string | null>(null)

	async function handleSubmit() {
		setSubmitting(true)
		setError(null)
		const result = await authClient.resetPassword({ newPassword, token })
		setSubmitting(false)
		if (result.error) {
			setError(t('auth.resetPasswordInvalidToken'))
			return
		}
		setSuccess(true)
	}

	return (
		// At a large accessibility font scale this card could exceed the
		// viewport with no way to reach "Réinitialiser"; `style`/`contentContainerStyle`
		// split (same idiom as AssetScreen's own ScrollView) keeps today's layout when
		// the content fits, and only scrolls once it doesn't.
		<ScrollView
			style={styles.container}
			contentContainerStyle={[styles.content, { paddingTop: safeAreaTopInset + spacing[6] }]}
			keyboardShouldPersistTaps="handled"
		>
			<View style={styles.card}>
				<Text style={styles.title}>{t('auth.resetPasswordTitle')}</Text>
				{success ? (
					<Text style={styles.success}>{t('auth.resetPasswordSuccess')}</Text>
				) : (
					<>
						<TextInput
							style={styles.input}
							placeholder={t('auth.newPassword')}
							placeholderTextColor={colors.mutedForeground}
							accessibilityLabel={t('auth.newPassword')}
							secureTextEntry
							value={newPassword}
							onChangeText={setNewPassword}
						/>
						{error ? <Text style={styles.error}>{error}</Text> : null}
						<TouchableOpacity
							style={[styles.button, !submitting && !newPassword && styles.buttonDisabled]}
							onPress={handleSubmit}
							disabled={submitting || !newPassword}
							accessibilityRole="button"
							accessibilityLabel={t('auth.resetPasswordSubmit')}
						>
							{submitting ? (
								<ActivityIndicator color={colors.primaryForeground} />
							) : (
								<Text style={styles.buttonText}>{t('auth.resetPasswordSubmit')}</Text>
							)}
						</TouchableOpacity>
					</>
				)}
				{success ? (
					<TouchableOpacity
						onPress={onDone}
						accessibilityRole="button"
						accessibilityLabel={t('auth.backToLogin')}
					>
						<Text style={styles.backLink}>{t('auth.backToLogin')}</Text>
					</TouchableOpacity>
				) : null}
			</View>
		</ScrollView>
	)
}

const useStyles = themedStyles((colors) => ({
	container: { flex: 1, backgroundColor: colors.background },
	content: { flexGrow: 1 },
	card: {
		marginHorizontal: spacing[4],
		backgroundColor: colors.card,
		borderRadius: radius.xl,
		padding: spacing[5],
		gap: spacing[3],
	},
	title: {
		fontSize: fontSize.lg,
		fontFamily: fontFamily.heading.bold,
		color: colors.foreground,
	},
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
	},
	// Warm[500], not warm[300]; see LoginScreen's `buttonDisabled` comment.
	buttonDisabled: { backgroundColor: colors.disabledFill },
	buttonText: {
		color: colors.primaryForeground,
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
	},
	success: { color: colors.mutedForeground, fontSize: fontSize.sm },
	error: { color: colors.dangerText, fontSize: fontSize.sm, textAlign: 'center' },
	backLink: {
		color: colors.mutedForeground,
		fontSize: fontSize.sm,
		textDecorationLine: 'underline',
		textAlign: 'center',
	},
}))
