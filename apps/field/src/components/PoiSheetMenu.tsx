import { Pencil, Trash2 } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { StyleSheet, TouchableOpacity, View } from 'react-native'

import { fontFamily, shadow, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

interface Props {
	top: number // just under the sheet's header
	onDismiss: () => void
	onEdit: () => void
	onDelete: () => void
}

// The POI sheet's ⋯ menu (planche 15): « Modifier », « Supprimer ». A tap anywhere
// else on the sheet closes it.
export function PoiSheetMenu({ top, onDismiss, onEdit, onDelete }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	return (
		<>
			<TouchableOpacity
				style={StyleSheet.absoluteFill}
				activeOpacity={1}
				onPress={onDismiss}
				accessible={false}
				testID="poi-sheet-menu-dismiss"
			/>
			<View style={[styles.menu, { top }]} testID="poi-sheet-menu">
				<TouchableOpacity
					style={styles.item}
					onPress={() => {
						onDismiss()
						onEdit()
					}}
					accessibilityRole="menuitem"
				>
					<Pencil size={20} color={colors.foreground} />
					<Text style={styles.label}>{t('field.destination.editPoi')}</Text>
				</TouchableOpacity>
				<TouchableOpacity
					style={styles.item}
					onPress={() => {
						onDismiss()
						onDelete()
					}}
					accessibilityRole="menuitem"
				>
					<Trash2 size={20} color={colors.dangerText} />
					<Text style={[styles.label, styles.danger]}>{t('field.destination.deletePoi')}</Text>
				</TouchableOpacity>
			</View>
		</>
	)
}

const useStyles = themedStyles((colors) => ({
	menu: {
		position: 'absolute',
		right: 36,
		minWidth: 180,
		paddingVertical: 4,
		borderRadius: 12,
		backgroundColor: colors.card,
		...shadow.lg,
	},
	item: {
		minHeight: 48,
		paddingHorizontal: 14,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 12,
	},
	label: {
		fontSize: 16,
		fontFamily: fontFamily.medium,
		color: colors.foreground,
	},
	danger: { color: colors.dangerText },
}))
