import { Eraser, UserX } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useDeferredSheetOpen } from '../hooks/useDeferredSheetOpen'
import { fontFamily, fontSize, spacing, themedStyles } from '../theme'
import { BottomSheet } from './BottomSheet'
import { MyDataRow } from './MyDataRow'
import { SettingsRow } from './SettingsRow'
import { Text } from './Text'

// "Compte et données", the single red entry point over the two
// danger zones ProfileScreen used to show back to back at the bottom of the
// page. Each keeps its own sheet and its own confirmation text (WipeLocalDataSheet,
// DeleteAccountSheet, both unchanged) — this sheet only regroups their doorway.
interface Props {
	visible: boolean
	onClose: () => void
	onOpenWipeLocalData: () => void
	onOpenDeleteAccount: () => void
}

export function AccountAndDataSheet({
	visible,
	onClose,
	onOpenWipeLocalData,
	onOpenDeleteAccount,
}: Props) {
	const styles = useStyles()
	const { t } = useTranslation()
	// Deferred so this sheet's own `BottomSheet` has actually dismissed before the
	// target opener fires (see useDeferredSheetOpen for why: two `Modal`s briefly coexisting
	// is refused by iOS/UIKit and wedges the modal host, including for this sheet's own
	// "Effacer les données locales", the ticket's first symptom).
	const { closeThenOpen, handleDismissed } = useDeferredSheetOpen(onClose)

	return (
		<BottomSheet visible={visible} onClose={onClose} onDismissed={handleDismissed}>
			<Text style={styles.title}>{t('field.profile.accountAndDataRowTitle')}</Text>
			<View style={styles.rows}>
				<MyDataRow />
				<SettingsRow
					icon={Eraser}
					title={t('field.wipeLocalData.entryPoint')}
					tone="danger"
					onPress={() => closeThenOpen(onOpenWipeLocalData)}
				/>
				<SettingsRow
					icon={UserX}
					title={t('field.deleteAccount.entryPoint')}
					tone="danger"
					onPress={() => closeThenOpen(onOpenDeleteAccount)}
				/>
			</View>
		</BottomSheet>
	)
}

const useStyles = themedStyles((colors) => ({
	title: {
		fontSize: fontSize.lg,
		fontFamily: fontFamily.heading.bold,
		color: colors.foreground,
	},
	rows: { gap: spacing[1] },
}))
