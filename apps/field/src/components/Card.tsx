import type { ReactNode } from 'react'
import { View, type ViewStyle } from 'react-native'

import { radius, spacing, themedStyles } from '../theme'

interface Props {
	children: ReactNode
	style?: ViewStyle
}

// Shared bordered-card shape (reuse over ad hoc per-screen
// markup) for AssetScreen's own sections (assignment summary, status,
// phone, roster) — replaces each one's previously duplicated card styling.
// `radius.xl` rather than the ad hoc `radius.lg` those sections used before,
// matching MissionBanner's own card radius for visual consistency across
// this screen (MissionBanner itself stays its own amber-coded component —
// out of scope per the ticket — this is just the same corner radius).
export function Card({ children, style }: Props) {
	const styles = useStyles()
	return <View style={[styles.card, style]}>{children}</View>
}

const useStyles = themedStyles((colors) => ({
	card: {
		width: '100%',
		backgroundColor: colors.card,
		borderRadius: radius.xl,
		borderWidth: 1,
		borderColor: colors.border,
		padding: spacing[4],
		gap: spacing[3],
	},
}))
