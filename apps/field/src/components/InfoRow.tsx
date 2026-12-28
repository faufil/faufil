import type { ReactNode } from 'react'
import { View } from 'react-native'

import { fontFamily, fontSize, spacing, themedStyles } from '../theme'
import { Text } from './Text'

interface Props {
	label: string
	// The common case: a plain right-aligned value string, styled consistently
	// (AccountInfoCard's organization/role/server rows, DiagnosticsSection's SDK
	// state/last-upload rows). `testID` only applies to this case.
	value?: string
	testID?: string
	// The escape hatch for a value that isn't plain text (AccountInfoCard's
	// language row renders a LanguagePicker here). Ignored when `value` is set.
	children?: ReactNode
}

// One horizontal label ↔ value line. The value takes the remaining
// width and right-aligns, so a longer value (e.g. an offgrid server address)
// wraps within its own column instead of colliding with the label.
// Extracted from ProfileScreen so AccountInfoCard/DiagnosticsSection
// can share it instead of duplicating the layout.
export function InfoRow({ label, value, testID, children }: Props) {
	const styles = useStyles()
	return (
		<View style={styles.row}>
			<Text style={styles.rowLabel}>{label}</Text>
			<View style={styles.rowValue}>
				{value !== undefined ? (
					<Text style={styles.rowValueText} testID={testID}>
						{value}
					</Text>
				) : (
					children
				)}
			</View>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	// `flex-start` keeps the label pinned to the top when a long value wraps to
	// a second line.
	row: {
		flexDirection: 'row',
		justifyContent: 'space-between',
		alignItems: 'center',
		gap: spacing[3],
	},
	rowLabel: { fontSize: fontSize.sm, color: colors.mutedForeground, flexShrink: 0 },
	rowValue: { flex: 1, alignItems: 'flex-end' },
	rowValueText: {
		fontSize: fontSize.base,
		fontFamily: fontFamily.medium,
		color: colors.foreground,
		textAlign: 'right',
	},
}))
