import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ActivityIndicator, TouchableOpacity } from 'react-native'

import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { BottomSheet } from './BottomSheet'
import { Text } from './Text'

// A plain "Se déconnecter" tap used to call useSignOut() with no confirmation
// at all, even though it performs the exact same drain → wipe sequence the deliberate
// "Effacer les données locales" button already gates behind a named-consequences
// confirmation (see WipeLocalDataSheet). This sheet closes that
// gap for the ordinary sign-out entry points (ProfileScreen, OperationPickerScreen)
// without reusing WipeLocalDataSheet's own copy — "sign out" and "erase local data"
// are distinct actions to the person tapping them, even though useSignOut.ts happens
// to implement both identically today.

interface Props {
	visible: boolean
	onClose: () => void
	onConfirm: () => Promise<void>
}

export function SignOutConfirmSheet({ visible, onClose, onConfirm }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const [pending, setPending] = useState(false)
	const [error, setError] = useState<string | null>(null)

	function handleClose() {
		setError(null)
		onClose()
	}

	async function handleConfirm() {
		if (pending) return
		setPending(true)
		setError(null)
		try {
			await onConfirm()
		} catch (submitError) {
			console.warn('[SignOutConfirmSheet] sign out failed', submitError)
			setError(t('field.profile.signOutError'))
			setPending(false)
		}
	}

	return (
		<BottomSheet visible={visible} onClose={handleClose}>
			<Text style={styles.title}>{t('field.profile.signOutConfirmTitle')}</Text>
			<Text style={styles.message}>{t('field.profile.signOutConfirmMessage')}</Text>

			{error ? <Text style={styles.error}>{error}</Text> : null}

			<TouchableOpacity
				style={styles.dangerButton}
				disabled={pending}
				onPress={() => void handleConfirm()}
				accessibilityRole="button"
				accessibilityLabel={t('field.profile.signOut')}
				accessibilityState={{ disabled: pending }}
			>
				{pending ? (
					<ActivityIndicator color={colors.dangerText} />
				) : (
					<Text style={styles.dangerButtonText}>{t('field.profile.signOut')}</Text>
				)}
			</TouchableOpacity>

			<TouchableOpacity onPress={handleClose} accessibilityRole="button">
				<Text style={styles.cancel}>{t('common.cancel')}</Text>
			</TouchableOpacity>
		</BottomSheet>
	)
}

const useStyles = themedStyles((colors) => ({
	title: {
		fontSize: fontSize.lg,
		fontFamily: fontFamily.heading.bold,
		color: colors.foreground,
	},
	message: { fontSize: fontSize.sm, color: colors.foreground, marginTop: spacing[2] },
	dangerButton: {
		backgroundColor: colors.dangerSurface,
		borderRadius: radius.md,
		padding: spacing[4] - 2,
		alignItems: 'center',
		marginTop: spacing[4],
	},
	dangerButtonText: {
		color: colors.dangerText,
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
	},
	error: { color: colors.dangerText, fontSize: fontSize.sm, marginTop: spacing[2] },
	cancel: {
		color: colors.mutedForeground,
		textAlign: 'center',
		fontSize: fontSize.sm,
		marginTop: spacing[3],
	},
}))
