import { View } from 'react-native'
import type { MessageQuoteView } from '../lib/message-quote'
import { fontFamily, fontSize, radius, spacing, themedStyles } from '../theme'
import { Text } from './Text'

// The message a reply quotes, inside its bubble: a flat tint, the author in
// bold, then two lines of text at most. On a self bubble (`primary-500`) the tint is
// a darker green so the white text stays legible.
export function MessageQuote({ quote, isSelf }: { quote: MessageQuoteView; isSelf: boolean }) {
	const styles = useStyles()
	return (
		<View
			testID="message-quote"
			style={[styles.quote, isSelf ? styles.quoteSelf : styles.quoteReceived]}
		>
			<Text style={[styles.author, isSelf && styles.onSelf]} numberOfLines={1}>
				{quote.author}
			</Text>
			<Text style={[styles.text, isSelf && styles.onSelf]} numberOfLines={2}>
				{quote.text}
			</Text>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	quote: { borderRadius: radius.sm, paddingHorizontal: spacing[2], paddingVertical: spacing[1] },
	quoteReceived: { backgroundColor: colors.muted },
	quoteSelf: { backgroundColor: colors.selfBubbleInset },
	author: {
		fontSize: fontSize.xs,
		fontFamily: fontFamily.semibold,
		color: colors.foreground,
	},
	text: { fontSize: fontSize.xs, color: colors.mutedForeground },
	onSelf: { color: colors.onSelfBubble },
}))
