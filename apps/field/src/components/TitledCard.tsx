import type { ReactNode } from 'react'
import { View } from 'react-native'

import { fontFamily, fontSize, radius, shadow, spacing, themedStyles } from '../theme'
import { Text } from './Text'

interface Props {
	title: string
	children: ReactNode
	// A single-row card (e.g. ProfileScreen's "Transmission de position")
	// otherwise inherits the same vertical padding as a multi-row card, sized for
	// several rows separated by Dividers: 16px top/bottom around a 48px tappable
	// row makes an 80px card for 20px of content. `compact` shrinks that padding
	// to 8px (64px total, the row's own 48px tap target unchanged) — an explicit
	// opt-in per call site rather than an automatic child-count check, which would
	// misfire the moment a card's row count becomes conditional.
	compact?: boolean
}

// A discreet uppercase title over a bordered card, the layout every
// titled group in ProfileScreen/AccountInfoCard/DiagnosticsSection shares.
// Extracted once AccountInfoCard and DiagnosticsSection split off
// ProfileScreen and each ended up with their own byte-identical copy of this
// same section/sectionTitle/card trio.
export function TitledCard({ title, children, compact }: Props) {
	const styles = useStyles()
	return (
		<View style={styles.section}>
			<Text style={styles.sectionTitle}>{title}</Text>
			<View style={[styles.card, compact && styles.cardCompact]}>{children}</View>
		</View>
	)
}

interface DividerProps {
	// /§1.5 — a `TitledCard`'s own 16px horizontal padding otherwise
	// insets every child, including a rule meant to read as a hairline across
	// the whole card (the maquette's "Votre affectation" divider, and the
	// roster's per-group rule below). `full` cancels exactly that padding via
	// a matching negative margin rather than the card learning about its
	// children's dividers — the divider is the one that needs to escape, not
	// the card that needs a variant.
	full?: boolean
}

// A plain horizontal rule between two InfoRows inside a TitledCard — its own
// component (rather than a bare inline `<View style={...} />` at each call
// site) so the border color lives in one place.
export function Divider({ full }: DividerProps = {}) {
	const styles = useStyles()
	return <View style={[styles.divider, full && styles.dividerFull]} />
}

const useStyles = themedStyles((colors) => ({
	section: { gap: spacing[2], width: '100%' },
	sectionTitle: {
		fontSize: fontSize.xs,
		fontFamily: fontFamily.heading.semibold,
		color: colors.mutedForeground,
		textTransform: 'uppercase',
		letterSpacing: 0.5,
		marginLeft: spacing[1],
	},
	card: {
		backgroundColor: colors.card,
		borderRadius: radius.lg,
		borderWidth: 1,
		borderColor: colors.border,
		padding: spacing[4],
		gap: spacing[3],
		...shadow.sm,
	},
	// Horizontal padding unchanged (cards in the same column stay
	// aligned); only vertical padding shrinks, since it's the one dimension
	// sized for rows this card variant never has.
	cardCompact: {
		paddingVertical: spacing[2],
	},
	divider: { height: 1, backgroundColor: colors.border },
	// Cancels `card`'s own `padding: spacing[4]` on both sides — see the
	// `DividerProps.full` comment above.
	dividerFull: { marginHorizontal: -spacing[4] },
}))
