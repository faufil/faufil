import { Bell } from 'lucide-react-native'
import { TouchableOpacity, View } from 'react-native'

import { useAnnounceOnAppear } from '../hooks/useAnnounceOnAppear'
import { useForegroundNotice } from '../hooks/useForegroundNotice'
import { useSafeAreaTopInset } from '../hooks/useSafeAreaTopInset'
import { MAP_EDGE_PX, mapCardsTop } from '../lib/map-chrome-layout'
import type { NotificationData } from '../lib/notifications/types'
import { useOperationHeaderHeight } from '../lib/operation-header-height'
import { fontFamily, shadow, spacing, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

const BELOW_HEADER_PX = 8

// Just under the top row: the map's (Operation name and SOS, whose frame `mapCardsTop` is
// measured from) or, on the other tabs, the Operation header.
export function foregroundNoticeTop(onMap: boolean, safeTop: number, headerHeight: number) {
	return onMap ? mapCardsTop(safeTop) : headerHeight + BELOW_HEADER_PX
}

// What iOS's banner used to show with the app open, drawn by the app under the top
// row so the SOS button stays visible and usable. The sound is still the system's (see
// foreground-notice.ts); a touch opens the same screen as the notification.
export function ForegroundNoticeBanner({
	onMap,
	onOpen,
}: {
	onMap: boolean
	onOpen: (data: NotificationData | undefined) => void
}) {
	const styles = useStyles()
	const { colors } = useTheme()
	const safeTop = useSafeAreaTopInset()
	const headerHeight = useOperationHeaderHeight()
	const { notice, open } = useForegroundNotice(onOpen)
	const label = notice ? [notice.title, notice.body].filter(Boolean).join('. ') : null
	useAnnounceOnAppear(label)

	if (!notice) return null

	return (
		<View
			style={[styles.host, { top: foregroundNoticeTop(onMap, safeTop, headerHeight) }]}
			pointerEvents="box-none"
			accessibilityLiveRegion="polite"
		>
			<TouchableOpacity
				style={styles.card}
				onPress={open}
				testID="foreground-notice"
				accessibilityRole="button"
				accessibilityLabel={label ?? undefined}
			>
				<Bell size={22} color={colors.primary} />
				<View style={styles.texts}>
					{notice.title !== '' && (
						<Text style={styles.title} numberOfLines={1}>
							{notice.title}
						</Text>
					)}
					{notice.body !== '' && (
						<Text style={styles.body} numberOfLines={2}>
							{notice.body}
						</Text>
					)}
				</View>
			</TouchableOpacity>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	host: {
		position: 'absolute',
		left: MAP_EDGE_PX,
		right: MAP_EDGE_PX,
	},
	card: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3],
		minHeight: 52,
		backgroundColor: colors.card,
		paddingVertical: spacing[3],
		paddingHorizontal: spacing[4],
		borderRadius: 12,
		...shadow.md,
	},
	texts: { flex: 1 },
	title: {
		fontSize: 16,
		fontFamily: fontFamily.semibold,
		color: colors.cardForeground,
	},
	body: {
		fontSize: 15,
		fontFamily: fontFamily.normal,
		color: colors.cardForeground,
	},
}))
