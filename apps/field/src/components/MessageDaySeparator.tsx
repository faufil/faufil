import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import type { DaySeparatorLabel } from '../lib/day-separator'
import { formatLocaleDate } from '../lib/format-locale-date'
import { fontFamily, fontSize, radius, spacing, themedStyles } from '../theme'
import { Text } from './Text'

interface Props {
	label: DaySeparatorLabel
	language: string
}

// The pill between two days' worth of groups in a channel's bubble list. The
// "today"/"yesterday" decision itself is `resolveDaySeparatorLabel`'s (message-timeline.ts
// via day-separator.ts); this only turns that verdict into the displayed pill.
export function MessageDaySeparator({ label, language }: Props) {
	const styles = useStyles()
	const { t } = useTranslation()
	const text =
		label.kind === 'today'
			? t('field.messages.day.today')
			: label.kind === 'yesterday'
				? t('field.messages.day.yesterday')
				: formatLocaleDate(language, label.date)
	return (
		<View style={styles.daySeparator}>
			<Text style={styles.daySeparatorText}>{text}</Text>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	daySeparator: { alignItems: 'center', paddingVertical: spacing[2] },
	daySeparatorText: {
		fontSize: fontSize.xs,
		fontFamily: fontFamily.semibold,
		color: colors.mutedForeground,
		backgroundColor: colors.muted,
		borderRadius: radius.lg,
		paddingHorizontal: spacing[3],
		paddingVertical: spacing[1],
	},
}))
