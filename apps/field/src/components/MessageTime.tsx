import { useTranslation } from 'react-i18next'
import { type StyleProp, type TextStyle, TouchableOpacity, View } from 'react-native'

import { formatLocaleTime } from '../lib/format-locale-date'
import { formatWrittenAtMention, formatWrittenOrReceived } from '../lib/message-written-at'
import { useHelpTip } from './HelpTip'
import { Text } from './Text'
import { TipBubble } from './TipBubble'

// The footer text is 12 px (`fontSize.xs`), its line a little more: 16 above and below
// make the 44 px a finger needs.
const TIME_HIT_SLOP = { top: 16, bottom: 16, left: 8, right: 8 }
// The text's height plus the arrow, so the bubble sits just above the time.
const TIP_OFFSET = 26

interface Props {
	label?: string // « Envoyé » before the time, on a self bubble
	receivedAt: Date
	writtenAt?: Date | null
	language: string
	style: StyleProp<TextStyle>
}

// « 17:31 », or « 17:31 · Écrit à 14:02 » for a message that arrived late. Only
// the late one answers a touch, with a bubble giving both times (no hover on a phone).
export function MessageTime({ label, receivedAt, writtenAt, language, style }: Props) {
	const { t } = useTranslation()
	const time = formatLocaleTime(language, receivedAt)
	const base = label ? `${label} · ${time}` : time
	const mention = formatWrittenAtMention(receivedAt, writtenAt, language, t)
	if (!writtenAt || !mention) return <Text style={style}>{base}</Text>
	const lines = [
		formatWrittenOrReceived('written', writtenAt, receivedAt, language, t),
		formatWrittenOrReceived('received', receivedAt, writtenAt, language, t),
	]
	return <LateTime text={`${base} · ${mention}`} lines={lines} style={style} />
}

function LateTime(props: { text: string; lines: string[]; style: StyleProp<TextStyle> }) {
	const tip = useHelpTip()
	return (
		<View {...tip.containerProps}>
			<TouchableOpacity
				onPress={tip.toggle}
				hitSlop={TIME_HIT_SLOP}
				accessibilityRole="button"
				accessibilityLabel={`${props.text}. ${props.lines.join(', ')}`}
				accessibilityState={{ expanded: tip.open }}
				testID="message-time-late"
			>
				<Text style={props.style}>{props.text}</Text>
			</TouchableOpacity>
			{tip.open && <TipBubble text={props.lines.join('\n')} bottom={TIP_OFFSET} />}
		</View>
	)
}
