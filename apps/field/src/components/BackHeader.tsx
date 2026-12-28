import { ArrowLeft } from 'lucide-react-native'
import { TouchableOpacity, View } from 'react-native'

import { useSafeAreaTopInset } from '../hooks/useSafeAreaTopInset'
import { reportOperationHeaderHeight } from '../lib/operation-header-height'
import { fontFamily, fontSize, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

// The top bar of a detail opened inside a tab (« ← Alertes »), in place of the
// Operation's `OperationHeader`, with the same frame.
export function BackHeader({
	label,
	accessibilityLabel,
	onPress,
}: { label: string; accessibilityLabel: string; onPress: () => void }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const safeAreaTopInset = useSafeAreaTopInset()
	return (
		<View
			style={[styles.header, { paddingTop: safeAreaTopInset + 8 }]}
			onLayout={reportOperationHeaderHeight}
		>
			<TouchableOpacity
				style={styles.back}
				onPress={onPress}
				accessibilityRole="button"
				accessibilityLabel={accessibilityLabel}
				testID="operation-header-back"
			>
				<ArrowLeft color={colors.foreground} size={24} />
				<Text style={styles.label}>{label}</Text>
			</TouchableOpacity>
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
	back: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 12,
		minHeight: 48,
		paddingHorizontal: 8,
	},
	label: { fontSize: fontSize.lg, fontFamily: fontFamily.heading.bold, color: colors.foreground },
}))
