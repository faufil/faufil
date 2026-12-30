import {
	type IconName,
	type MessageLocation,
	type MessageMention,
	formatDistanceMeters,
	isMessageLocationLabel,
} from '@faufil/domain'
import { ChevronRight, LocateFixed, MapPin } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { type MessagePlaces, useMessagePlacesContext } from '../hooks/useMessagePlaces'
import { formatLocaleTime } from '../lib/format-locale-date'
import { ICON_COMPONENTS } from '../lib/icons'
import { type PlaceDetail, resolveMessagePlace, splitMentions } from '../lib/message-place'
import { statusTextColor } from '../lib/status-text-color'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { BUBBLE_TEXT_SIZE, LINE_HEIGHT, MessageMentionChip } from './MessageMention'
import { Text } from './Text'

interface Props {
	messageId: string
	text: string
	location?: MessageLocation | null
	mentions?: MessageMention[]
	isSelf: boolean
	lineWidth?: number
}

// The text, its mentions as chips, then the place card. The text is
// left out when it only repeats the place's label.
export function MessageBody({ messageId, text, location, mentions, isSelf, lineWidth }: Props) {
	const places = useMessagePlacesContext()
	const shownText = isMessageLocationLabel(text, location) ? '' : text
	return (
		<>
			{shownText ? (
				<BodyText {...{ text: shownText, mentions, isSelf, places, lineWidth }} />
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
	lineWidth?: number
}

function BodyText({ text, mentions, isSelf, places, lineWidth }: BodyTextProps) {
	const styles = useStyles()
	const style = isSelf ? styles.textSelf : styles.text
	if (!mentions?.length) return <Text style={style}>{text}</Text>
	return (
		<Text style={style}>
			{splitMentions(text, mentions).map((segment, index, all) =>
				segment.assetId ? (
					<MessageMentionChip
						startsParagraph={index === 0 || (all[index - 1]?.text.endsWith('\n') ?? false)}
						key={`${index}-${segment.text}`}
						segment={{ text: segment.text, assetId: segment.assetId }}
						isSelf={isSelf}
						places={places}
						lineWidth={lineWidth}
					/>
				) : (
					segment.text
				),
			)}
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
