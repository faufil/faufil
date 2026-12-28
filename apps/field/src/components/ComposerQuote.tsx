import { X } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { fontFamily, fontSize, spacing, themedStyles, useTheme } from '../theme'
import { Text } from './Text'
import { GENEROUS_HIT_SLOP } from './hit-slop'

interface Props {
	quote: { text: string; author: string }
	onClear: () => void
}

// The message being answered, above the composer: who wrote it, then its text.
export function ComposerQuote({ quote, onClear }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	return (
		<View style={styles.citation}>
			<View style={styles.citationBody}>
				<Text style={styles.citationLabel}>
					{t('field.messages.replyingTo', { name: quote.author })}
				</Text>
				<Text style={styles.citationText} numberOfLines={2}>
					{quote.text}
				</Text>
			</View>
			<TouchableOpacity
				onPress={onClear}
				accessibilityRole="button"
				accessibilityLabel={t('field.messages.removeQuote')}
				hitSlop={GENEROUS_HIT_SLOP}
			>
				<X size={16} color={colors.mutedForeground} />
			</TouchableOpacity>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	citation: {
		flexDirection: 'row',
		alignItems: 'flex-start',
		justifyContent: 'space-between',
		gap: spacing[2],
		backgroundColor: colors.muted,
		borderTopWidth: 1,
		borderTopColor: colors.border,
		paddingHorizontal: spacing[3],
		paddingVertical: spacing[2],
	},
	citationBody: { flex: 1, gap: spacing[1] },
	citationLabel: {
		fontSize: fontSize.xs,
		fontFamily: fontFamily.semibold,
		color: colors.mutedForeground,
	},
	citationText: { fontSize: fontSize.sm, color: colors.foreground },
}))
