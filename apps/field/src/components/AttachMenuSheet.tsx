import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { type AttachKind, attachChoices } from '../lib/attach-choices'
import { fontSize, spacing, themedStyles, useTheme } from '../theme'
import { BottomSheet } from './BottomSheet'
import { Text } from './Text'

interface Props {
	visible: boolean
	filesFull?: boolean // Only « Joindre un lieu » is left
	onClose: () => void
	onPick: (kind: AttachKind) => void
}

// The choices behind the attach button. The picker or sheet opens only once this sheet
// has finished closing: iOS refuses to present over a sheet still on screen.
export function AttachMenuSheet({ visible, filesFull = false, onClose, onPick }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const chosen = useRef<AttachKind | null>(null)
	return (
		<BottomSheet
			visible={visible}
			onClose={onClose}
			onDismissed={() => {
				const kind = chosen.current
				chosen.current = null
				if (kind) onPick(kind)
			}}
		>
			<View style={styles.list}>
				{attachChoices(filesFull).map(({ kind, labelKey, Icon }) => (
					<TouchableOpacity
						key={kind}
						style={styles.row}
						onPress={() => {
							chosen.current = kind
							onClose()
						}}
						accessibilityRole="button"
						testID={`attach-${kind}`}
					>
						<Icon size={22} color={colors.strongIcon} />
						<Text style={styles.label}>{t(labelKey)}</Text>
					</TouchableOpacity>
				))}
			</View>
		</BottomSheet>
	)
}

const useStyles = themedStyles((colors) => ({
	list: { paddingVertical: spacing[2] },
	row: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3],
		minHeight: 52,
		paddingHorizontal: spacing[4],
	},
	label: { fontSize: fontSize.base, color: colors.foreground },
}))
