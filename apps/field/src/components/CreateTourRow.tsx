import { ChevronRight, Route } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { fontFamily, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

export type CreateTourEntry = { offline: boolean; onPress: () => void }

// « Créer une tournée » at the bottom of « Ajouter un POI » (screen 5 of
// docs/design-refs/2634-tournee-mobile). Without the Liaison, greyed with « Pas de réseau »:
// every point would be refused.
export function CreateTourRow({ offline, onPress }: CreateTourEntry) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	return (
		<>
			<View style={styles.divider} />
			<TouchableOpacity
				style={[styles.row, offline && styles.disabled]}
				onPress={onPress}
				disabled={offline}
				accessibilityRole="button"
				accessibilityLabel={t('field.tour.create')}
				accessibilityHint={offline ? t('field.tour.noNetwork') : undefined}
				accessibilityState={{ disabled: offline }}
				testID="add-poi-create-tour"
			>
				<Route size={22} color={colors.primary} />
				<Text style={styles.label}>{t('field.tour.create')}</Text>
				{offline ? (
					<Text style={styles.status}>{t('field.tour.noNetwork')}</Text>
				) : (
					<ChevronRight size={22} color={colors.mutedIcon} />
				)}
			</TouchableOpacity>
		</>
	)
}

// The same row as « Tous les types » above it; it wraps at a large text size.
const useStyles = themedStyles((colors) => ({
	divider: { height: 1, backgroundColor: colors.border },
	row: {
		minHeight: 52,
		flexDirection: 'row',
		flexWrap: 'wrap',
		alignItems: 'center',
		gap: 10,
		paddingHorizontal: 12,
		paddingVertical: 8,
		borderRadius: 12,
		backgroundColor: colors.muted,
	},
	label: { flex: 1, fontSize: 16, fontFamily: fontFamily.semibold, color: colors.foreground },
	status: { fontSize: 15, color: colors.mutedText },
	disabled: { opacity: 0.5 },
}))
