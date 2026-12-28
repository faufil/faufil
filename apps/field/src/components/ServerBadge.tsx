import { ChevronRight } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'
import { Text } from './Text'

import { shouldShowServerPicker, useServerProfile } from '../lib/server-profile'
import { MIN_TOUCH_TARGET } from '../lib/touch-target'
import { fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { ServerPickerModal } from './ServerPickerModal'

// The login screen's way into the server picker. The pill only shows once there's
// an actual choice or the crew is off the default (shouldShowServerPicker). Until
// then a discreet link opens the picker: someone on a self-hosted instance has no account
// on the project's server, so the "Plus" tab gesture is out of their reach.
export function ServerBadge() {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const { profile } = useServerProfile()
	const [pickerVisible, setPickerVisible] = useState(false)
	const label =
		profile.id === 'offgrid'
			? t('auth.serverOffgridLabel')
			: profile.id === 'custom'
				? t('auth.serverCustomLabel')
				: profile.label

	return (
		<>
			{shouldShowServerPicker(profile.id) ? (
				// pill-with-border-and-chevron per the mockup.
				<TouchableOpacity
					style={styles.envBadge}
					onPress={() => setPickerVisible(true)}
					accessibilityRole="button"
					accessibilityLabel={t('auth.serverPickerTitle')}
				>
					<View
						style={[
							styles.envDot,
							profile.id === 'production' ? styles.envDotProd : styles.envDotLocal,
						]}
					/>
					<Text style={styles.envText}>
						{label} · {profile.apiUrl}
					</Text>
					<ChevronRight size={14} color={colors.mutedForeground} />
				</TouchableOpacity>
			) : (
				<TouchableOpacity
					style={styles.link}
					onPress={() => setPickerVisible(true)}
					accessibilityRole="link"
				>
					<Text style={styles.linkText}>{t('auth.serverUseOther')}</Text>
				</TouchableOpacity>
			)}
			<ServerPickerModal visible={pickerVisible} onClose={() => setPickerVisible(false)} />
		</>
	)
}

const useStyles = themedStyles((colors) => ({
	// `radius.xl` (14px) exceeds half this pill's height, same full-rounding trick
	// as BottomSheet.tsx's handle bar (no `radius.full` token exists in @faufil/design-tokens).
	envBadge: {
		flexDirection: 'row',
		alignSelf: 'center',
		alignItems: 'center',
		gap: spacing[2],
		borderWidth: 1,
		borderColor: colors.border,
		borderRadius: radius.xl,
		paddingVertical: spacing[1],
		paddingHorizontal: spacing[3],
	},
	envDot: { width: 8, height: 8, borderRadius: 4 },
	envDotProd: { backgroundColor: colors.primary },
	envDotLocal: { backgroundColor: colors.warning },
	envText: { fontSize: fontSize.xs, color: colors.mutedForeground },
	link: { alignSelf: 'center', minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' },
	linkText: {
		fontSize: fontSize.xs,
		color: colors.mutedForeground,
		textDecorationLine: 'underline',
	},
}))
