import { ChevronUp, Route } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity } from 'react-native'

import { fontFamily, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

type Props = { summary: string; onOpen: () => void }

// What is left of the Tournée, « 8 points · 12,1 km · 6 h 45 », above the tabs.
export function TourStrip({ summary, onOpen }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	return (
		<TouchableOpacity
			style={styles.strip}
			onPress={onOpen}
			accessibilityRole="button"
			accessibilityLabel={`${t('field.tour.title')}, ${summary}`}
			accessibilityState={{ expanded: false }}
			testID="tour-strip"
		>
			<Route color={colors.primaryStrong} size={20} />
			<Text style={styles.title}>{t('field.tour.title')}</Text>
			<Text style={styles.count}>{summary}</Text>
			<ChevronUp color={colors.mutedForeground} size={20} />
		</TouchableOpacity>
	)
}

const useStyles = themedStyles((colors) => ({
	strip: {
		minHeight: 52,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
		paddingHorizontal: 16,
		borderTopWidth: 1,
		borderTopColor: colors.border,
		backgroundColor: colors.card,
	},
	title: {
		fontSize: 15,
		fontFamily: fontFamily.semibold,
		color: colors.foreground,
	},
	count: { flex: 1, fontSize: 14, color: colors.mutedText },
}))
