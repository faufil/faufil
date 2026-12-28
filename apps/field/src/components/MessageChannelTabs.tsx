import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'
import { type ChannelKind, channelUnreadCount } from '../lib/message-channels'
import type { RouterOutputs } from '../lib/trpc'
import { fontFamily, radius, shadow, spacing, themedStyles } from '../theme'
import { Text } from './Text'

type ThreadRow = RouterOutputs['message']['threads'][number]

interface Props {
	channels: ChannelKind[]
	activeChannel: ChannelKind
	onSelect: (channel: ChannelKind) => void
	threads: ReadonlyArray<ThreadRow>
	assignment: { assetId: string; teamId: string | null } | null
}

// Coordinateur/Mon équipe/Tous, the open one is the compose target
// (MessagesScreen owns that decision, this only renders the bar and reports taps). Each
// tab's own unread dot sums whatever `message.threads` rows fold into it — see
// `channelUnreadCount`'s own comment on why an `organization` thread lights up "Tous".
export function MessageChannelTabs({
	channels,
	activeChannel,
	onSelect,
	threads,
	assignment,
}: Props) {
	const styles = useStyles()
	const { t } = useTranslation()
	return (
		<View style={styles.tabBar}>
			{channels.map((channel) => {
				const isActive = channel === activeChannel
				const unread = channelUnreadCount(channel, threads, assignment) > 0
				return (
					<TouchableOpacity
						key={channel}
						style={[styles.tab, isActive && styles.tabActive]}
						onPress={() => onSelect(channel)}
						accessibilityRole="button"
						accessibilityLabel={t(`field.messages.tab.${channel}`)}
					>
						<Text style={[styles.tabText, isActive && styles.tabTextActive]}>
							{t(`field.messages.tab.${channel}`)}
						</Text>
						{unread && (
							<View style={styles.tabDot} accessibilityLabel={t('field.messages.unread')} />
						)}
					</TouchableOpacity>
				)
			})}
		</View>
	)
}

// Segmented control, replacing the three underlined tabs: a rounded
// warm-100 track, three equal pills inside, the active one lifted onto `card`
// with a soft shadow. Two assumed departures from the mockup, both explained
// where they're decided: the unread dot is `primary` (green — a channel
// with mail isn't a failure or an urgency, `destructive`'s actual meaning on
// this screen) rather than the mockup's red, and the pill is 40px tall rather
// than the mockup's 32px (38px with its own padding) — under the 44px
// touch-target floor, but the deliberate compromise landed on here rather than
// pushing the whole bar past the mockup's proportions.
const TAB_HEIGHT = 40
const TRACK_PADDING = 4

const useStyles = themedStyles((colors) => ({
	tabBar: {
		flexDirection: 'row',
		backgroundColor: colors.muted,
		borderRadius: radius.lg,
		padding: TRACK_PADDING,
	},
	tab: {
		flex: 1,
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'center',
		gap: spacing[1],
		height: TAB_HEIGHT,
		borderRadius: radius.md,
		backgroundColor: 'transparent',
	},
	tabActive: { backgroundColor: colors.card, ...shadow.sm },
	tabText: {
		fontSize: 13,
		fontFamily: fontFamily.semibold,
		color: colors.mutedForeground,
	},
	tabTextActive: { color: colors.foreground },
	tabDot: {
		width: 6,
		height: 6,
		borderRadius: 3,
		backgroundColor: colors.primary,
	},
}))
