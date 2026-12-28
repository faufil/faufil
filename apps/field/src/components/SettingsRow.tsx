import { ChevronRight } from 'lucide-react-native'
import type { ComponentType } from 'react'
import { TouchableOpacity, View } from 'react-native'

import type { ThemeColors } from '../theme'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

// The "Session"/"Aide et maintenance" row shape from the maquette: a
// tinted icon square, a title, an optional one-line consequence under it, and a
// trailing chevron. One component rather than each card hand-rolling its own,
// so the tone palette (which icon background pairs with which text color) lives
// in one place instead of drifting card to card.
export type SettingsRowTone = 'neutral' | 'primary' | 'amber' | 'danger' | 'resume'

const TONE_STYLES: Record<
	SettingsRowTone,
	{ iconBackground: keyof ThemeColors; iconColor: keyof ThemeColors; titleColor: keyof ThemeColors }
> = {
	neutral: {
		iconBackground: 'muted',
		iconColor: 'neutralStrong',
		titleColor: 'foreground',
	},
	primary: {
		iconBackground: 'primarySurface',
		iconColor: 'primaryStrong',
		titleColor: 'foreground',
	},
	amber: {
		iconBackground: 'warningSurface',
		iconColor: 'warningStrong',
		titleColor: 'foreground',
	},
	danger: {
		iconBackground: 'dangerSurface',
		iconColor: 'dangerText',
		titleColor: 'dangerText',
	},
	// "Reprendre le suivi" — the one row the maquette pairs an amber
	// background with the *primary* icon tint rather than amber-on-amber, so it
	// reads as the escape from the amber pause row above it, not a peer of it.
	resume: {
		iconBackground: 'warningSurface',
		iconColor: 'primaryDeep',
		titleColor: 'foreground',
	},
}

interface Props {
	icon: ComponentType<{ size?: number; color?: string }>
	title: string
	description?: string
	tone?: SettingsRowTone
	onPress: () => void
	testID?: string
	accessibilityLabel?: string
}

export function SettingsRow({
	icon: Icon,
	title,
	description,
	tone = 'neutral',
	onPress,
	testID,
	accessibilityLabel,
}: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { iconBackground, iconColor, titleColor } = TONE_STYLES[tone]
	return (
		<TouchableOpacity
			style={styles.row}
			onPress={onPress}
			accessibilityRole="button"
			accessibilityLabel={accessibilityLabel ?? title}
			testID={testID}
		>
			<View style={[styles.iconWrap, { backgroundColor: colors[iconBackground] }]}>
				<Icon size={18} color={colors[iconColor]} />
			</View>
			<View style={styles.textWrap}>
				<Text style={[styles.title, { color: colors[titleColor] }]}>{title}</Text>
				{description ? <Text style={styles.description}>{description}</Text> : null}
			</View>
			<ChevronRight size={20} color={colors.mutedForeground} />
		</TouchableOpacity>
	)
}

const useStyles = themedStyles((colors) => ({
	// Acceptance criterion: "aucune cible tactile sous 44 px" (this app's own floor is 48,
	// see other rows) even when a row carries no description line.
	row: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3],
		minHeight: 48,
	},
	iconWrap: {
		width: 36,
		height: 36,
		borderRadius: radius.md,
		alignItems: 'center',
		justifyContent: 'center',
	},
	textWrap: { flex: 1, gap: 2 },
	title: {
		fontSize: fontSize.sm,
		fontFamily: fontFamily.semibold,
	},
	description: { fontSize: fontSize.xs, color: colors.mutedForeground },
}))
