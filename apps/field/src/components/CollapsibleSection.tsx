import { ChevronDown, ChevronRight } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { TouchableOpacity, View } from 'react-native'

import { fontFamily, fontSize, spacing, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

interface Props {
	title: string
	// Collapsed unless set: the diagnostics group stays hidden by default.
	defaultExpanded?: boolean
	children: ReactNode
	testID?: string
}

// A lightweight disclosure: a tappable uppercase title + chevron over a
// body that is collapsed by default. No external Accordion/Collapsible lib (none
// exists in this app), and the title matches the discreet uppercase section
// headers used across ProfileScreen so it reads as a peer of the other sections.
//
// The body stays mounted and is merely hidden (`display: 'none'`) while collapsed
// rather than unmounted, so a disclosed control (e.g. ProfileScreen's debug-
// logging switch, which loads its stored value on mount) keeps its state and
// behaves identically once revealed — collapsing changes default visibility only,
// never behavior.
export function CollapsibleSection({ title, defaultExpanded = false, children, testID }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const [expanded, setExpanded] = useState(defaultExpanded)
	const Chevron = expanded ? ChevronDown : ChevronRight
	return (
		<View style={styles.section} testID={testID}>
			<TouchableOpacity
				style={styles.header}
				onPress={() => setExpanded((value) => !value)}
				accessibilityRole="button"
				accessibilityState={{ expanded }}
				testID={testID ? `${testID}-toggle` : undefined}
			>
				<Text style={styles.title}>{title}</Text>
				<Chevron size={18} color={colors.mutedForeground} />
			</TouchableOpacity>
			<View
				style={[styles.body, !expanded && styles.bodyHidden]}
				testID={testID ? `${testID}-body` : undefined}
			>
				{children}
			</View>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	section: { gap: spacing[2] },
	// Title on the left, chevron on the right — the whole row is the toggle.
	header: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		gap: spacing[2],
	},
	// Mirrors ProfileScreen's own `sectionTitle` (discreet uppercase header) so a
	// collapsible reads as a peer of the always-open titled sections around it.
	title: {
		fontSize: fontSize.xs,
		fontFamily: fontFamily.heading.semibold,
		color: colors.mutedForeground,
		textTransform: 'uppercase',
		letterSpacing: 0.5,
		marginLeft: spacing[1],
	},
	// Same vertical rhythm between disclosed sub-sections as the page uses between
	// its top-level ones (ProfileScreen `content` gap).
	body: { gap: spacing[6] },
	bodyHidden: { display: 'none' },
}))
