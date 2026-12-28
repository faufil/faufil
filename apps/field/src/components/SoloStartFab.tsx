import { Footprints } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import type { SoloOutingApi } from '../hooks/useSoloOuting'
import { MAP_BOTTOM_ROW_PX as ROW_BOTTOM } from '../lib/map-chrome-layout'
import { fontFamily, fontSize, shadow, spacing, themedStyles, useTheme } from '../theme'
import { Text } from './Text'
// « Partir en solo », a map button among the others. Absent when the Operation does
// not allow Sorties en solo, and while one is running or waiting to end.
export function SoloStartFab({ solo, onPress }: { solo: SoloOutingApi; onPress: () => void }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	if (!solo.enabled || solo.outing || solo.endQueued) return null
	return (
		<View style={styles.slot} pointerEvents="box-none">
			<TouchableOpacity
				onPress={onPress}
				accessibilityRole="button"
				testID="solo-start"
				style={styles.button}
			>
				<Footprints size={20} color={colors.primary} />
				<Text style={styles.label}>{t('field.soloOuting.start')}</Text>
			</TouchableOpacity>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	slot: { position: 'absolute', left: 0, right: 0, bottom: ROW_BOTTOM, alignItems: 'center' },
	button: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[2],
		height: 48,
		paddingHorizontal: spacing[4],
		borderRadius: 24,
		backgroundColor: colors.card,
		...shadow.md,
	},
	label: {
		fontSize: fontSize.sm,
		fontFamily: fontFamily.bold,
		color: colors.foreground,
	},
}))
