import { AlarmClockOff, ChevronDown, ChevronUp } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native'

import { fontFamily, fontSize, spacing, themedStyles, useTheme } from '../theme'
import { SoloOutingActions } from './SoloOutingActions'
import {
	type SoloOutingCardProps,
	SoloProgressLine,
	SoloReminderWarnings,
	hasReminderWarning,
	soloIconColor,
	useSoloOutingContent,
	useSoloOutingDetail,
} from './SoloOutingContent'
import { SoloOutingTextCap } from './SoloOutingTextCap'
import { Text } from './Text'

// The most of the screen the card may take: above it, the map keeps its buttons
// clear of the top row and the SOS.
export const LARGE_BANNER_MAX_SHARE = 0.25
// The card's own text stops growing here, so « Terminer », « Continuer » and « ⋯ » still
// sit on one row of a 360 pt wide screen. It equals LARGE_TEXT_FONT_SCALE: past the
// size where this card takes over, its own text no longer grows. What is folded away grows as the system says.
export const LARGE_BANNER_FONT_CAP = 1.5

// The Sortie en solo card at a large system text size (useLargeText): the question
// and its answers, the label, the countdown and the reminder warnings behind a tap. A
// reminder warning opens it until folded by hand: the details scroll inside the quarter.
export function SoloOutingCompactCard({ solo, outing, onOpenOptions }: SoloOutingCardProps) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { height } = useWindowDimensions()
	const [folded, setFolded] = useState<boolean | null>(null)
	const content = useSoloOutingContent(solo, outing)
	const detail = useSoloOutingDetail(solo, content.detail)
	const Icon = content.icon
	const due = content.tone === 'due'
	const tint = due && styles.dueText
	const expanded = folded === null ? hasReminderWarning(solo) : !folded
	const Chevron = expanded ? ChevronDown : ChevronUp
	return (
		<View
			testID="solo-outing-banner"
			style={[
				styles.banner,
				due && styles.bannerDue,
				{ maxHeight: height * LARGE_BANNER_MAX_SHARE },
			]}
		>
			{expanded && (
				<ScrollView style={styles.details} testID="solo-outing-details">
					<SoloReminderWarnings solo={solo} />
					<View style={styles.detailText}>
						<Text style={[styles.label, tint]}>{content.label}</Text>
						{detail !== null && (
							<Text
								style={[styles.detail, tint]}
								testID={solo.checkInPending ? 'solo-check-in-pending' : undefined}
							>
								{detail}
							</Text>
						)}
					</View>
				</ScrollView>
			)}
			<SoloProgressLine remaining={content.remaining} />
			<Pressable
				onPress={() => setFolded(expanded)}
				accessibilityRole="button"
				accessibilityState={{ expanded }}
				accessibilityLabel={[content.label, content.title, detail].filter(Boolean).join('. ')}
				testID="solo-outing-toggle"
				style={styles.header}
			>
				<Icon size={20} color={due ? colors.warningText : soloIconColor(colors)[content.tone]} />
				<Text
					style={[styles.title, tint]}
					numberOfLines={2}
					maxFontSizeMultiplier={LARGE_BANNER_FONT_CAP}
				>
					{content.title}
				</Text>
				{!expanded && hasReminderWarning(solo) && (
					<AlarmClockOff size={20} color={colors.warningText} testID="solo-warning-folded" />
				)}
				<Chevron size={20} color={colors.mutedForeground} />
			</Pressable>
			<View style={styles.actions}>
				<SoloOutingTextCap.Provider value={LARGE_BANNER_FONT_CAP}>
					<SoloOutingActions
						solo={solo}
						endAsked={due && solo.nextReminderKind === 'end'}
						due={due}
						onOpenOptions={onOpenOptions}
					/>
				</SoloOutingTextCap.Provider>
			</View>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	banner: {
		backgroundColor: colors.card,
		borderTopWidth: 1,
		borderTopColor: colors.border,
	},
	bannerDue: { backgroundColor: colors.warningSurface, borderTopColor: colors.warningDivider },
	// Shrinks first: the question and its answers always keep their room.
	details: { flexGrow: 0, flexShrink: 1 },
	detailText: { paddingHorizontal: spacing[3], paddingTop: spacing[2] },
	header: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[2],
		minHeight: 44,
		paddingTop: spacing[2],
		paddingHorizontal: spacing[3],
	},
	title: {
		flex: 1,
		fontSize: fontSize.base,
		fontFamily: fontFamily.bold,
		color: colors.foreground,
	},
	actions: {
		flexDirection: 'row',
		flexWrap: 'wrap',
		justifyContent: 'flex-end',
		gap: spacing[2],
		paddingVertical: spacing[2],
		paddingHorizontal: spacing[3],
	},
	label: {
		fontSize: fontSize.xs,
		fontFamily: fontFamily.semibold,
		color: colors.mutedForeground,
	},
	detail: { fontSize: fontSize.xs, color: colors.mutedForeground },
	dueText: { color: colors.warningText },
}))
