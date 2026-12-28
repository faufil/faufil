import { View } from 'react-native'

import { useSafeAreaTopInset } from '../hooks/useSafeAreaTopInset'
import { reportOperationHeaderHeight } from '../lib/operation-header-height'
import { fontFamily, fontSize, themedStyles } from '../theme'
import { Text } from './Text'

// An Operation's top bar (the Stack header is off). No back arrow: leave from "More".
export function OperationHeader({ title, subtitle }: { title?: string; subtitle?: string }) {
	const styles = useStyles()
	const safeAreaTopInset = useSafeAreaTopInset()
	return (
		<View
			style={[styles.header, { paddingTop: safeAreaTopInset + 8 }]}
			onLayout={reportOperationHeaderHeight}
		>
			<View style={styles.headerTitleColumn}>
				<Text style={styles.headerTitle} numberOfLines={1}>
					{title}
				</Text>
				{/* The Team on "Moi", the Operation Role elsewhere; absent until loaded. */}
				{subtitle !== undefined && (
					<Text style={styles.headerSubtitle} numberOfLines={1}>
						{subtitle}
					</Text>
				)}
			</View>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	header: {
		flexDirection: 'row',
		alignItems: 'center',
		paddingHorizontal: 8,
		paddingBottom: 8,
		backgroundColor: colors.card,
		borderBottomWidth: 1,
		borderBottomColor: colors.border,
	},
	headerTitleColumn: { flex: 1, alignItems: 'center' },
	headerTitle: {
		textAlign: 'center',
		fontSize: fontSize.lg,
		fontFamily: fontFamily.heading.bold,
		color: colors.foreground,
	},
	// The maquette's literal 13px, like every other section subtitle.
	headerSubtitle: {
		textAlign: 'center',
		fontSize: 13,
		fontFamily: fontFamily.normal,
		color: colors.mutedForeground,
	},
}))
