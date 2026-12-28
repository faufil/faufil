import { View } from 'react-native'

import { useSafeAreaBottomInset } from '../hooks/useSafeAreaBottomInset'
import { getAppVersionValue } from '../lib/app-version'
import { fontSize, spacing, themedStyles } from '../theme'
import { Text } from './Text'
import { ThemePicker } from './ThemePicker'

// Under the sign-in form: the theme is set here too, before any
// sign-in, and the version is readable. LoginScreen renders it inside its ScrollView,
// so with the keyboard open it scrolls with the card instead of covering it.
export function LoginFooter() {
	const styles = useStyles()
	const safeAreaBottomInset = useSafeAreaBottomInset()
	return (
		<View style={[styles.footer, { paddingBottom: safeAreaBottomInset + spacing[4] }]}>
			<ThemePicker />
			<Text style={styles.version}>{getAppVersionValue()}</Text>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	// `marginTop: 'auto'` takes the room left under the card (the ScrollView content has
	// `flexGrow: 1`), so the footer sits at the bottom of a tall screen and right under
	// the card on a short one.
	footer: {
		marginTop: 'auto',
		paddingTop: spacing[6],
		alignItems: 'center',
		gap: spacing[3],
	},
	// Same discreet style as the version footer of « Plus » (ProfileScreen).
	version: {
		textAlign: 'center',
		fontSize: fontSize.xs,
		color: colors.mutedForeground,
	},
}))
