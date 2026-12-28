import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ActivityIndicator, TouchableOpacity, View } from 'react-native'

import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { BottomSheet } from './BottomSheet'
import { Text } from './Text'

// The settings-screen local-wipe button. Unlike
// DeleteAccountSheet, this carries no typed-confirmation-word gate: the
// local wipe asks only for "un dialogue de confirmation qui nomme ce qui est détruit",
// a lighter bar than an irreversible account deletion.
//
// `onConfirm` is `useSignOut()` itself, unmodified — the wipe button performs the exact
// same drain → stop-tracking → revoke-session → wipe sequence an ordinary sign-out does
// (see useSignOut.ts), so this component owns no destructive logic of
// its own, only the confirmation. On success there is nothing to close back to: signing
// out drops the app to the login screen, unmounting this sheet along with everything
// else in the authenticated tree.

interface Props {
	visible: boolean
	onClose: () => void
	onConfirm: () => Promise<void>
}

export function WipeLocalDataSheet({ visible, onClose, onConfirm }: Props) {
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
			console.warn('[WipeLocalDataSheet] wipe failed', submitError)
			setError(t('field.wipeLocalData.error'))
			setPending(false)
		}
	}

	return (
		<BottomSheet visible={visible} onClose={handleClose}>
			<Text style={styles.title}>{t('field.wipeLocalData.title')}</Text>

			{/* Every consequence named, on purpose:
			    an omission here is a lie by omission, not a shorter warning. */}
			<View style={styles.consequences}>
				<Consequence text={t('field.wipeLocalData.consequencePositions')} />
				<Consequence text={t('field.wipeLocalData.consequenceMessages')} />
				<Consequence text={t('field.wipeLocalData.consequenceStatusChanges')} />
				<Consequence text={t('field.wipeLocalData.consequenceSignedOut')} />
			</View>

			{error ? <Text style={styles.error}>{error}</Text> : null}

			<TouchableOpacity
				style={styles.dangerButton}
				disabled={pending}
				onPress={() => void handleConfirm()}
				accessibilityRole="button"
				accessibilityLabel={t('field.wipeLocalData.submit')}
				accessibilityState={{ disabled: pending }}
			>
				{pending ? (
					<ActivityIndicator color={colors.dangerText} />
				) : (
					<Text style={styles.dangerButtonText}>{t('field.wipeLocalData.submit')}</Text>
				)}
			</TouchableOpacity>

			<TouchableOpacity onPress={handleClose} accessibilityRole="button">
				<Text style={styles.cancel}>{t('common.cancel')}</Text>
			</TouchableOpacity>
		</BottomSheet>
	)
}

function Consequence({ text }: { text: string }) {
	const styles = useStyles()
	return (
		<View style={styles.consequenceRow}>
			<Text style={styles.bullet}>•</Text>
			<Text style={styles.consequenceText}>{text}</Text>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	title: {
		fontSize: fontSize.lg,
		fontFamily: fontFamily.heading.bold,
		color: colors.foreground,
	},
	consequences: { gap: spacing[2] },
	consequenceRow: { flexDirection: 'row', gap: spacing[2] },
	bullet: { color: colors.mutedForeground, fontSize: fontSize.sm },
	consequenceText: { flex: 1, color: colors.foreground, fontSize: fontSize.sm },
	dangerButton: {
		backgroundColor: colors.dangerSurface,
		borderRadius: radius.md,
		padding: spacing[4] - 2,
		alignItems: 'center',
	},
	dangerButtonText: {
		color: colors.dangerText,
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
	},
	error: { color: colors.dangerText, fontSize: fontSize.sm },
	cancel: { color: colors.mutedForeground, textAlign: 'center', fontSize: fontSize.sm },
}))
