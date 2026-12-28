import {
	type IconName,
	type MessageLocation,
	type MessageMention,
	formatDistanceMeters,
	isMessageLocationLabel,
} from '@faufil/domain'
import { ChevronRight, LocateFixed, MapPin } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { Pressable, TouchableOpacity, View } from 'react-native'

import { type MessagePlaces, useMessagePlacesContext } from '../hooks/useMessagePlaces'
import { formatLocaleTime } from '../lib/format-locale-date'
import { ICON_COMPONENTS } from '../lib/icons'
import { type PlaceDetail, resolveMessagePlace, splitMentions } from '../lib/message-place'
import { statusTextColor } from '../lib/status-text-color'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

// The mockup's own bubble text size, as in MessageBubbleGroup.
const BUBBLE_TEXT_SIZE = 14.5
const LINE_HEIGHT = BUBBLE_TEXT_SIZE * 1.6

// The mention chip is one line high; its hitSlop brings the touch area to 44 px.
export const MENTION_CHIP_HEIGHT = LINE_HEIGHT
const MIN_TOUCH = 44
const MENTION_SLOP = Math.ceil((MIN_TOUCH - MENTION_CHIP_HEIGHT) / 2)
export const MENTION_HIT_SLOP = { top: MENTION_SLOP, bottom: MENTION_SLOP, left: 6, right: 6 }
// An inline view sits on the baseline: move it down by the text's descent so it lines up.
const MENTION_BASELINE_SHIFT = 7

interface Props {
	messageId: string
	text: string
	location?: MessageLocation | null
	mentions?: MessageMention[]
	isSelf: boolean
}

// The text, its mentions as chips, then the place card. The text is
// left out when it only repeats the place's label.
export function MessageBody({ messageId, text, location, mentions, isSelf }: Props) {
	const places = useMessagePlacesContext()
	const shownText = isMessageLocationLabel(text, location) ? '' : text
	return (
		<>
			{shownText ? (
				<BodyText text={shownText} mentions={mentions} isSelf={isSelf} places={places} />
			) : null}
			{location && (
				<PlaceCard messageId={messageId} location={location} isSelf={isSelf} places={places} />
			)}
		</>
	)
}

interface BodyTextProps {
	text: string
	mentions?: MessageMention[]
	isSelf: boolean
	places: MessagePlaces | null
}

// A mention of a Moyen this phone shows opens the map on it; any other stays in bold.
function BodyText({ text, mentions, isSelf, places }: BodyTextProps) {
	const styles = useStyles()
	const style = isSelf ? styles.textSelf : styles.text
	if (!mentions?.length) return <Text style={style}>{text}</Text>
	return (
		<Text style={style}>
			{splitMentions(text, mentions).map((segment, index) => {
				const key = `${index}-${segment.text}`
				if (!segment.assetId) return segment.text
				const at = places?.visibleAssets.get(segment.assetId)
				if (!at || !places) {
					return (
						<Text key={key} style={styles.mentionPlain}>
							{segment.text}
						</Text>
					)
				}
				const located = { id: segment.assetId, ...at }
				return (
					<Pressable
						key={key}
						style={[styles.mention, isSelf ? styles.mentionSelf : styles.mentionReceived]}
						hitSlop={MENTION_HIT_SLOP}
						accessibilityRole="link"
						accessibilityLabel={segment.text}
						testID={`message-mention-${segment.assetId}`}
						onPress={() => places.openPlace({ located, poiId: null, marker: null, sheet: null })}
					>
						<Text
							style={[
								styles.mentionText,
								isSelf ? styles.mentionTextSelf : styles.mentionTextReceived,
							]}
						>
							{segment.text}
						</Text>
					</Pressable>
				)
			})}
		</Text>
	)
}

interface CardProps {
	messageId: string
	location: MessageLocation
	isSelf: boolean
	places: MessagePlaces | null
}

function PlaceCard({ messageId, location, isSelf, places }: CardProps) {
	const styles = useStyles()
	const { colors, scheme } = useTheme()
	const { t, i18n } = useTranslation()
	const view = resolveMessagePlace(
		location,
		messageId,
		places?.reading ?? null,
		places?.pois ?? new Map(),
	)
	const fallback = location.kind === 'self' ? LocateFixed : MapPin
	const Icon = ICON_COMPONENTS[view.icon as IconName] ?? fallback
	const typeColor = view.poiTypeId ? places?.poiColors.get(view.poiTypeId) : undefined
	const iconColor = typeColor
		? statusTextColor(typeColor, scheme, colors)
		: location.kind === 'point'
			? colors.warningStrong
			: colors.primaryStrong
	const title = view.title ?? t('field.messages.place.myPosition')
	const detail = detailText(view.detail, t, i18n.language)
	const request = view.request
	const content = (
		<>
			<Icon size={22} color={iconColor} />
			<View style={styles.cardText}>
				<Text style={styles.cardTitle} numberOfLines={2}>
					{title}
				</Text>
				{detail ? <Text style={styles.cardDetail}>{detail}</Text> : null}
			</View>
			{request && <ChevronRight size={20} color={colors.mutedForeground} />}
		</>
	)
	const cardStyle = [styles.card, isSelf ? styles.cardSelf : styles.cardReceived]
	if (!request || !places) {
		return (
			<View
				style={cardStyle}
				accessible
				accessibilityLabel={[title, detail].filter(Boolean).join(', ')}
			>
				{content}
			</View>
		)
	}
	return (
		<TouchableOpacity
			style={cardStyle}
			onPress={() => places.openPlace(request)}
			accessibilityRole="button"
			accessibilityLabel={[title, detail].filter(Boolean).join(', ')}
			testID={`message-place-${messageId}`}
		>
			{content}
		</TouchableOpacity>
	)
}

function detailText(
	detail: PlaceDetail | null,
	t: (key: string, options?: Record<string, unknown>) => string,
	language: string,
): string | null {
	if (!detail) return null
	switch (detail.type) {
		case 'distance':
			return t('field.messages.place.distance', {
				distance: formatDistanceMeters(detail.meters, language),
			})
		case 'coordinates':
			return detail.text
		case 'authorAt':
			return t('field.messages.place.authorAt', { time: formatLocaleTime(language, detail.at) })
		default:
			return t(`field.messages.place.${detail.type}`)
	}
}

const useStyles = themedStyles((colors) => ({
	text: {
		fontSize: BUBBLE_TEXT_SIZE,
		color: colors.foreground,
		lineHeight: LINE_HEIGHT,
	},
	textSelf: {
		fontSize: BUBBLE_TEXT_SIZE,
		color: colors.onSelfBubble,
		lineHeight: LINE_HEIGHT,
	},
	// An inline view: Android rounds its corners, and its height is the line's.
	mention: {
		height: MENTION_CHIP_HEIGHT,
		paddingHorizontal: spacing[1],
		borderRadius: radius.sm,
		transform: [{ translateY: MENTION_BASELINE_SHIFT }],
	},
	mentionReceived: { backgroundColor: colors.primarySurface },
	mentionSelf: { backgroundColor: colors.selfBubbleInset },
	mentionText: {
		fontSize: BUBBLE_TEXT_SIZE,
		lineHeight: LINE_HEIGHT,
		fontFamily: fontFamily.semibold,
	},
	mentionTextReceived: { color: colors.primaryStrong },
	mentionTextSelf: { color: colors.onSelfBubble },
	mentionPlain: { fontFamily: fontFamily.semibold },
	card: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3],
		minHeight: 52,
		paddingHorizontal: spacing[3],
		paddingVertical: spacing[2],
		borderRadius: radius.md,
		marginTop: spacing[1],
	},
	cardReceived: { backgroundColor: colors.muted },
	cardSelf: { backgroundColor: colors.card },
	cardText: { flexGrow: 1, flexShrink: 1 }, // auto basis: a place-only bubble has no text to size it
	cardTitle: { fontSize: fontSize.base, fontFamily: fontFamily.semibold, color: colors.foreground },
	cardDetail: { fontSize: fontSize.sm, color: colors.mutedForeground },
}))
