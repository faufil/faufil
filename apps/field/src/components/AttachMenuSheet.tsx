import { Camera, FileText, Image as ImageIcon } from 'lucide-react-native'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import type { PickKind } from '../hooks/useComposerFiles'
import { fontSize, spacing, themedStyles, useTheme } from '../theme'
import { BottomSheet } from './BottomSheet'
import { Text } from './Text'

const CHOICES: ReadonlyArray<{ kind: PickKind; labelKey: string; Icon: typeof Camera }> = [
	{ kind: 'camera', labelKey: 'field.messages.files.takePhoto', Icon: Camera },
	{ kind: 'photos', labelKey: 'field.messages.files.choosePhoto', Icon: ImageIcon },
	{ kind: 'pdf', labelKey: 'field.messages.files.choosePdf', Icon: FileText },
]

interface Props {
	visible: boolean
	onClose: () => void
	onPick: (kind: PickKind) => void
}

// The three choices behind the attach button. The picker opens only once the sheet
// has finished closing: iOS refuses to present it over a sheet still on screen.
export function AttachMenuSheet({ visible, onClose, onPick }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const chosen = useRef<PickKind | null>(null)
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
				{CHOICES.map(({ kind, labelKey, Icon }) => (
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
