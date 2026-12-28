import { Flag } from 'lucide-react-native'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity } from 'react-native'

import type { SoloOutingApi } from '../hooks/useSoloOuting'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { BottomSheet } from './BottomSheet'
import { Text } from './Text'

interface Props {
	visible: boolean
	onClose: () => void
	onConfirm: () => Promise<void>
}

// A Check-in falling due while the sheet is open, or the Sortie ended elsewhere, takes
// over the confirmation: the card shows the new state, and the sheet does not come back after it.
// A Check-in already overdue when « Terminer la sortie » is pressed does not: the person is back
// and let the time pass, and ending must still work.
export function SoloEndConfirm({
	open,
	onClose,
	solo,
}: { open: boolean; onClose: () => void; solo: SoloOutingApi }) {
	const overdueAtOpen = useRef(solo.overdue)
	const wasOpen = useRef(false)
	if (open && !wasOpen.current) overdueAtOpen.current = solo.overdue
	wasOpen.current = open
	const fellDue = solo.overdue && !overdueAtOpen.current
	const askable = solo.outing !== null && !fellDue
	useEffect(() => {
		if (open && !askable) onClose()
	}, [open, askable, onClose])
	return <SoloEndConfirmSheet visible={open && askable} onClose={onClose} onConfirm={solo.end} />
}

// « Terminer la sortie », from the « ⋯ » menu, asks first: a tap in a pocket or with
// gloves stopped the Check-ins at once. The end itself is `useSoloOuting.end`, unchanged (queued
// without network, kept on a full outbox).
export function SoloEndConfirmSheet({ visible, onClose, onConfirm }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	// A ref, not state: a second tap in the same frame must not see a stale `false`.
	const sending = useRef(false)

	const confirm = () => {
		if (sending.current) return
		sending.current = true
		void onConfirm().finally(() => {
			sending.current = false
			onClose()
		})
	}

	return (
		<BottomSheet visible={visible} onClose={onClose}>
			<Text style={styles.title}>{t('field.soloOuting.endConfirmTitle')}</Text>
			<Text style={styles.message}>{t('field.soloOuting.endConfirmMessage')}</Text>
			<TouchableOpacity
				style={styles.confirmButton}
				onPress={confirm}
				accessibilityRole="button"
				testID="solo-end-confirm"
			>
				<Flag size={18} color={colors.card} />
				<Text style={styles.confirmButtonText}>{t('field.soloOuting.endNow')}</Text>
			</TouchableOpacity>
			<TouchableOpacity
				onPress={onClose}
				accessibilityRole="button"
				style={styles.cancel}
				testID="solo-end-cancel"
			>
				<Text style={styles.cancelLabel}>{t('field.soloOuting.continue')}</Text>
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
	// The dark-neutral confirmation of `LeaveOperationConfirmSheet`: ending is not a danger.
	confirmButton: {
		flexDirection: 'row',
		justifyContent: 'center',
		alignItems: 'center',
		gap: spacing[2],
		backgroundColor: colors.foreground,
		borderRadius: radius.md,
		padding: spacing[4] - 2,
		marginTop: spacing[4],
	},
	confirmButtonText: {
		color: colors.card,
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
	},
	cancel: {
		minHeight: 44,
		alignItems: 'center',
		justifyContent: 'center',
		marginTop: spacing[1],
	},
	cancelLabel: { color: colors.mutedForeground, fontSize: fontSize.sm },
}))
