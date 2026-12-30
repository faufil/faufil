import { Fragment, useState } from 'react'
import { Platform, Pressable, View, useWindowDimensions } from 'react-native'

import type { MessagePlaces } from '../hooks/useMessagePlaces'
import { fontFamily, radius, spacing, themedStyles } from '../theme'
import { Text } from './Text'

// The mockup's own bubble text size, as in MessageBubbleGroup.
export const BUBBLE_TEXT_SIZE = 14.5
export const LINE_HEIGHT = BUBBLE_TEXT_SIZE * 1.6

// Lato's vertical metrics (hhea table, 2000 units per em), the same for both weights.
const ASCENT = 1974 / 2000
const DESCENT = 426 / 2000
const MIN_TOUCH = 44

export interface MentionGeometry {
	// Set, not left to the text: the box would then cut it to its own height.
	chipHeight: number
	// The chip's top, from the box the text holds for it.
	chipTop: number
	hitSlop: { top: number; bottom: number; left: number; right: number }
}

// The chip text's line, as the phone drew it. Android scales large text sizes less than
// the font scale, so only these are exact there.
export interface MentionMetrics {
	ascender: number
	lineHeight: number
}

// Lays the chip over the whole line box, whatever the font size. The box the text holds
// for the chip has no height, so the line keeps the height and the baseline of a line
// without a mention; the chip overflows it.
//
// Android puts the box on the baseline: the chip's top goes its own ascent above it, a
// value measured once drawn, worked out from the font before (Android centres the line
// on (ascent - descent) / 2 above the baseline). iOS puts the box the descent of the
// unscaled font above the line's bottom, whatever the text size: measured on the
// simulator at three sizes, the scaled descent put the chip 8 pt low at the largest.
export function mentionGeometry(
	fontScale: number,
	os: typeof Platform.OS,
	measured: Partial<MentionMetrics> = {},
): MentionGeometry {
	const size = BUBBLE_TEXT_SIZE * fontScale
	const lineHeight = measured.lineHeight ?? LINE_HEIGHT * fontScale
	let chipTop = DESCENT * BUBBLE_TEXT_SIZE - lineHeight
	if (os === 'android') {
		const descent = DESCENT * size
		chipTop = -(measured.ascender ?? (ASCENT * size - descent) / 2 + lineHeight / 2)
	}
	const slop = Math.max(0, Math.ceil((MIN_TOUCH - lineHeight) / 2))
	return {
		chipHeight: lineHeight,
		chipTop,
		hitSlop: { top: slop, bottom: slop, left: 6, right: 6 },
	}
}

// iOS reads a paragraph's line height on its first character: a chip there has none, so
// a paragraph opening on a mention lost its line height and cut the chip's top.
const PARAGRAPH_ANCHOR = '\u200B'

// Glued to the chip by the line breaker, it gives the chip's line the font's own height
// even when the chip is alone on it. Lato has this glyph, so no fallback font sets the line.
const LINE_ANCHOR = '\u200D'

interface Props {
	segment: { text: string; assetId: string }
	isSelf: boolean
	places: MessagePlaces | null
	// The text's width: a chip as wide as the line fits on none, and React Native then
	// draws it over the line before.
	lineWidth?: number
	startsParagraph: boolean
}

// A mention of a Moyen this phone shows opens the map on it; any other stays in bold.
export function MessageMentionChip({ segment, isSelf, places, lineWidth, startsParagraph }: Props) {
	const styles = useStyles()
	const { fontScale } = useWindowDimensions()
	const [measured, setMeasured] = useState<Partial<MentionMetrics>>({})
	const at = places?.visibleAssets.get(segment.assetId)
	if (!at || !places) return <Text style={styles.plain}>{segment.text}</Text>
	const geometry = mentionGeometry(fontScale, Platform.OS, measured)
	// Keeps the same object when nothing moved, or each layout would render again.
	const measure = (metrics: Partial<MentionMetrics>) =>
		setMeasured((m) =>
			Object.entries(metrics).every(([k, v]) => m[k as keyof MentionMetrics] === v)
				? m
				: { ...m, ...metrics },
		)
	const located = { id: segment.assetId, ...at }
	const maxWidth = lineWidth ? Math.floor(lineWidth) - 1 : undefined
	return (
		<Fragment>
			{startsParagraph ? PARAGRAPH_ANCHOR : null}
			<View style={styles.box} pointerEvents="box-none">
				<Pressable
					style={[
						styles.chip,
						isSelf ? styles.chipSelf : styles.chipReceived,
						{ height: geometry.chipHeight, marginTop: geometry.chipTop, maxWidth },
					]}
					hitSlop={geometry.hitSlop}
					accessibilityRole="link"
					accessibilityLabel={segment.text}
					testID={`message-mention-${segment.assetId}`}
					onPress={() => places.openPlace({ located, poiId: null, marker: null, sheet: null })}
				>
					<Text
						numberOfLines={1}
						onTextLayout={(event) => {
							const line = event.nativeEvent.lines[0]
							if (line) measure({ ascender: line.ascender, lineHeight: line.height })
						}}
						style={[styles.chipText, isSelf ? styles.chipTextSelf : styles.chipTextReceived]}
					>
						{segment.text}
					</Text>
				</Pressable>
			</View>
			{LINE_ANCHOR}
		</Fragment>
	)
}

const useStyles = themedStyles((colors) => ({
	box: { height: 0 },
	// Android rounds an inline view's corners.
	chip: { paddingHorizontal: spacing[1], borderRadius: radius.sm },
	chipReceived: { backgroundColor: colors.primarySurface },
	chipSelf: { backgroundColor: colors.selfBubbleInset },
	chipText: {
		fontSize: BUBBLE_TEXT_SIZE,
		lineHeight: LINE_HEIGHT,
		fontFamily: fontFamily.semibold,
	},
	chipTextReceived: { color: colors.primaryStrong },
	chipTextSelf: { color: colors.onSelfBubble },
	plain: { fontFamily: fontFamily.semibold },
}))
