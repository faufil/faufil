import { Bell } from 'lucide-react-native'
import { View } from 'react-native'
import { useKeyboardState } from 'react-native-keyboard-controller'

import type { SoloOutingApi } from '../hooks/useSoloOuting'
import type { ScheduledOuting } from '../lib/solo-outing-schedule'
import { fontFamily, fontSize, spacing, themedStyles, useTheme } from '../theme'
import { SoloOutingAnswers } from './SoloOutingAnswers'
import { useSoloOutingContent } from './SoloOutingContent'
import { Text } from './Text'

// The open keyboard covers the tab bar, and the Sortie en solo card above it. In
// Messages, a Check-in that falls due while typing shows here instead, on one line just above
// the field: the question, the deadline and the card's answers (« Tout va bien », or « Terminer »
// and « Continuer » for the planned end). Answering leaves the keyboard open and the draft
// untouched (the composer below is never remounted).
export function SoloCheckInComposerRow({ solo }: { solo: SoloOutingApi }) {
	const keyboardOpen = useKeyboardState((state) => state.isVisible)
	if (!keyboardOpen || !solo.outing) return null
	return <DueRow solo={solo} outing={solo.outing} />
}

function DueRow({ solo, outing }: { solo: SoloOutingApi; outing: ScheduledOuting }) {
	const styles = useStyles()
	const { colors } = useTheme()
	// Same reading as the card: « due » only past the deadline, and never under an announced absence.
	const content = useSoloOutingContent(solo, outing)
	if (content.tone !== 'due') return null
	const line = content.detail ? `${content.title} · ${content.detail}` : content.title

	return (
		<View style={styles.row} testID="solo-check-in-composer-row">
			<Bell size={16} color={colors.warningText} />
			<Text style={styles.text} numberOfLines={1}>
				{line}
			</Text>
			<SoloOutingAnswers
				solo={solo}
				endAsked={solo.nextReminderKind === 'end'}
				testIDSuffix="-composer"
			/>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	row: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[2],
		paddingVertical: spacing[1],
		paddingHorizontal: spacing[3],
		backgroundColor: colors.warningSurface,
		borderTopWidth: 1,
		borderTopColor: colors.warningDivider,
	},
	text: {
		flex: 1,
		fontSize: fontSize.sm,
		fontFamily: fontFamily.semibold,
		color: colors.warningText,
	},
}))
