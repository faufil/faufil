import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'
import { Text } from './Text'

import type { Language } from '../lib/language'
import { persistLanguage } from '../lib/language'
import { MIN_TOUCH_TARGET, hitSlopToReach } from '../lib/touch-target'
import { fontFamily, fontSize, radius, spacing, themedStyles } from '../theme'

const SEGMENT_HEIGHT = 26

// "Compact pill, highlighted selected state" segmented control, shared by
// LoginScreen's banner and ProfileScreen's card so the two never drift apart. Both
// read and write App.tsx's single i18next instance.
const LANGUAGES: Array<{ code: Language; label: string; accessibilityLabelKey: string }> = [
	{ code: 'fr', label: 'FR', accessibilityLabelKey: 'field.language.fr' },
	{ code: 'en', label: 'EN', accessibilityLabelKey: 'field.language.en' },
]

interface Props {
	// LoginScreen's banner sits on a dark primary background (see its
	// envBadge) — the default variant assumes a light card background instead
	// (ProfileScreen), so contrast needs flipping between the two.
	variant?: 'default' | 'onPrimary'
}

// One lookup per variant rather than re-branching `onPrimary ? A : B` at each
// of the four style sites below.
const VARIANT_STYLES = {
	default: {
		track: 'trackDefault',
		segmentSelected: 'segmentSelectedDefault',
		label: 'labelDefault',
		labelSelected: 'labelSelectedDefault',
	},
	onPrimary: {
		track: 'trackOnPrimary',
		segmentSelected: 'segmentSelectedOnPrimary',
		label: 'labelOnPrimary',
		labelSelected: 'labelSelectedOnPrimary',
	},
} as const satisfies Record<
	NonNullable<Props['variant']>,
	Record<string, keyof ReturnType<typeof useStyles>>
>

export function LanguagePicker({ variant = 'default' }: Props) {
	const styles = useStyles()
	const { t, i18n } = useTranslation()
	const variantStyles = VARIANT_STYLES[variant]

	function handleSelect(language: Language) {
		if (language === i18n.language) return
		void i18n.changeLanguage(language)
		void persistLanguage(language)
	}

	return (
		<View
			style={[styles.track, styles[variantStyles.track]]}
			accessibilityRole="radiogroup"
			accessibilityLabel={t('field.language.label')}
		>
			{LANGUAGES.map((language) => {
				const selected = i18n.language === language.code
				return (
					<TouchableOpacity
						key={language.code}
						style={[styles.segment, selected && styles[variantStyles.segmentSelected]]}
						onPress={() => handleSelect(language.code)}
						accessibilityRole="radio"
						accessibilityState={{ selected }}
						accessibilityLabel={t(language.accessibilityLabelKey)}
						hitSlop={hitSlopToReach({ height: SEGMENT_HEIGHT })}
					>
						<Text
							style={[
								styles.label,
								styles[variantStyles.label],
								selected && styles[variantStyles.labelSelected],
							]}
						>
							{language.label}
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
	},
	trackDefault: { backgroundColor: colors.muted },
	trackOnPrimary: { backgroundColor: colors.brandTrack },
	segment: {
		height: SEGMENT_HEIGHT,
		minWidth: MIN_TOUCH_TARGET,
		alignItems: 'center',
		justifyContent: 'center',
		borderRadius: radius.lg,
		paddingHorizontal: spacing[2],
	},
	segmentSelectedDefault: { backgroundColor: colors.card },
	segmentSelectedOnPrimary: { backgroundColor: colors.onBrand },
	label: {
		fontSize: fontSize.xs,
		fontFamily: fontFamily.semibold,
	},
	labelDefault: { color: colors.mutedForeground },
	labelOnPrimary: { color: colors.onBrand },
	labelSelectedDefault: { color: colors.foreground },
	labelSelectedOnPrimary: { color: colors.brandTrack },
}))
