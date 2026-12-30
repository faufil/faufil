import { Check } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { ActivityIndicator, TouchableOpacity } from 'react-native'

import type { SendPill as SendPillState } from '../lib/sends'
import { fontFamily, shadow, themedStyles, useTheme } from '../theme'
import { SendChannelIcon } from './SendChannelIcon'
import { Text } from './Text'

// The Operation's name at the top of the map, which shows a send in its place: « Envoi en
// Wi-Fi », then « Reçu » in green for 2 s, or « 3 envois en attente » in orange when
// nothing can leave. Keeps the name during an SOS. Opens « Envois ».
export function SendPill({
	pill,
	operationName,
	onPress,
}: { pill: SendPillState; operationName: string; onPress: () => void }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const label =
		pill.kind === 'idle'
			? operationName
			: pill.kind === 'sending'
				? t(`field.sends.sending.${pill.channel}`)
				: pill.kind === 'received'
					? t('field.sends.received')
					: t('field.sends.waiting', { count: pill.count })
	const tone =
		pill.kind === 'received' ? styles.received : pill.kind === 'waiting' ? styles.waiting : null
	const ink =
		pill.kind === 'received'
			? styles.receivedText
			: pill.kind === 'waiting'
				? styles.waitingText
				: null
	return (
		<TouchableOpacity
			onPress={onPress}
			accessibilityRole="button"
			accessibilityLabel={t('field.sends.openLabel', { state: label })}
			testID="send-pill"
			style={[styles.pill, tone]}
		>
			<SendChannelIcon channel={pill.channel} />
			<Text style={[styles.label, ink]} numberOfLines={1} testID="map-operation-name">
				{label}
			</Text>
			{pill.kind === 'sending' && <ActivityIndicator size="small" color={colors.mutedIcon} />}
			{pill.kind === 'received' && <Check size={18} color={colors.primaryStrong} />}
		</TouchableOpacity>
	)
}

const useStyles = themedStyles((colors) => ({
	pill: {
		maxWidth: '100%',
		height: 40,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		paddingLeft: 6,
		paddingRight: 14,
		borderRadius: 20,
		backgroundColor: colors.floatingCard,
		...shadow.md,
	},
	received: { backgroundColor: colors.primarySurface },
	waiting: { backgroundColor: colors.warningSurface },
	label: { flexShrink: 1, fontSize: 15, fontFamily: fontFamily.semibold, color: colors.foreground },
	receivedText: { color: colors.primaryStrong },
	waitingText: { color: colors.warningText },
}))
