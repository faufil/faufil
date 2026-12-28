import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import type { ThemePreference } from '../lib/theme-preference'
import { MIN_TOUCH_TARGET, hitSlopToReach } from '../lib/touch-target'
import { fontFamily, fontSize, radius, spacing, themedStyles } from '../theme'
import { useThemePreference } from '../theme/AppearanceProvider'
import { Text } from './Text'

// « Système », « Clair », « Sombre » side by side, the same pill control as
// LanguagePicker's on a card.
const CHOICES: ThemePreference[] = ['system', 'light', 'dark']

export function ThemePicker() {
	const styles = useStyles()
	const { t } = useTranslation()
	const { preference, setPreference } = useThemePreference()
	return (
		<View
			style={styles.track}
			accessibilityRole="radiogroup"
			accessibilityLabel={t('field.theme.label')}
		>
			{CHOICES.map((choice) => {
				const selected = preference === choice
				return (
					<TouchableOpacity
						key={choice}
						style={[styles.segment, selected && styles.segmentSelected]}
						onPress={() => {
							if (!selected) setPreference(choice)
						}}
						accessibilityRole="radio"
						accessibilityState={{ selected }}
						testID={`theme-choice-${choice}`}
						hitSlop={hitSlopToReach({ height: 26 })} // The platform floor
					>
						<Text style={[styles.label, selected && styles.labelSelected]}>
							{t(`field.theme.${choice}`)}
						</Text>
					</TouchableOpacity>
				)
			})}
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	track: {
		flexDirection: 'row',
		borderRadius: radius.xl,
		padding: 2,
		backgroundColor: colors.muted,
	},
	segment: {
		minHeight: 26,
		minWidth: MIN_TOUCH_TARGET,
		alignItems: 'center',
		justifyContent: 'center',
		borderRadius: radius.lg,
		paddingHorizontal: spacing[2],
	},
	segmentSelected: { backgroundColor: colors.card },
	label: { fontSize: fontSize.xs, fontFamily: fontFamily.semibold, color: colors.mutedForeground },
	labelSelected: { color: colors.foreground },
}))
