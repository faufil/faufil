import { sendChannelColors } from '@faufil/design-tokens'
import {
	MessageSquareMore,
	Satellite,
	SignalHigh,
	Waypoints,
	Wifi,
	WifiOff,
} from 'lucide-react-native'
import { View } from 'react-native'

import type { SendChannel } from '../lib/sends'
import { themedStyles, useTheme } from '../theme'

const ICONS = {
	wifi: Wifi,
	cellular: SignalHigh,
	offline: WifiOff,
	sms: MessageSquareMore,
	beacon: Waypoints,
	satellite: Satellite,
} as const

// The way a send goes, as a white icon on its own color. No network has no color: a
// crossed icon on the surface. Decorative: the text beside it always names the channel.
export function SendChannelIcon({ channel, size = 28 }: { channel: SendChannel; size?: number }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const Icon = ICONS[channel]
	const offline = channel === 'offline'
	const frame = { width: size, height: size, borderRadius: size / 2 }
	const fill = offline ? styles.offline : { backgroundColor: sendChannelColors[channel] }
	return (
		<View
			style={[styles.circle, frame, fill]}
			accessibilityElementsHidden
			importantForAccessibility="no-hide-descendants"
			testID={`send-channel-${channel}`}
		>
			<Icon size={size * 0.58} color={offline ? colors.foreground : colors.onSendChannel} />
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	circle: { alignItems: 'center', justifyContent: 'center' },
	offline: { borderWidth: 1.5, borderColor: colors.foreground, backgroundColor: colors.card },
}))
