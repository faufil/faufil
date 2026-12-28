import { ChevronRight, ListOrdered } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import type { TourNextLine } from '../lib/tour-next-line'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

// Maquette 12: « Ensuite : Citerne de Laval », « Puis 2 autres points », in one card
// with the destination banner above it (`children`, drawn `embedded`). Without a line, the
// banner alone, unchanged. Without a banner (the destination ended), the line alone.
export function TourNextCard({
	next,
	onPress,
	children,
}: { next: TourNextLine | null; onPress: () => void; children: ReactNode }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	if (!next) return <>{children}</>
	const title = t('field.tour.thenNext', { name: next.name ?? t('field.tour.unknownPoi') })
	const more = next.moreCount > 0 ? t('field.tour.thenMore', { count: next.moreCount }) : null
	return (
		<View style={styles.card}>
			{children}
			<TouchableOpacity
				style={styles.row}
				onPress={onPress}
				accessibilityRole="button"
				accessibilityLabel={more ? `${title}. ${more}` : title}
				testID="me-tour-next"
			>
				<View style={styles.iconSlot}>
					<ListOrdered size={22} color={colors.primaryStrong} />
				</View>
				<View style={styles.text}>
					<Text style={styles.title}>{title}</Text>
					{more && <Text style={styles.more}>{more}</Text>}
				</View>
				<ChevronRight size={18} color={colors.mutedForeground} />
			</TouchableOpacity>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	card: {
		width: '100%',
		backgroundColor: colors.card,
		borderRadius: radius.xl,
		borderWidth: 1,
		borderColor: colors.border,
		overflow: 'hidden',
	},
	row: {
		minHeight: 60,
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3],
		paddingHorizontal: spacing[4],
		paddingVertical: spacing[2],
	},
	iconSlot: { width: 40, alignItems: 'center' },
	text: { flex: 1, gap: 2 },
	title: { fontSize: fontSize.base, fontFamily: fontFamily.bold, color: colors.foreground },
	more: { fontSize: fontSize.sm, fontFamily: fontFamily.normal, color: colors.mutedForeground },
}))
