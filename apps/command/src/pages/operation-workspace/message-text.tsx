import { MapPin } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
	type MessageAttachment,
	type MessageLocation,
	type MessageMention,
	isMessageLocationLabel,
} from '@faufil/domain'

import { messagePreviewText } from './message-attachments'
import { MessageLocationCard } from './message-location-card'
import { canShowMentionedAsset, useMessageLocationActions } from './message-location-context'
import {
	type LocationPreviewSource,
	locationShortName,
	mentionSegments,
} from './message-location-view'

// A Message's text, its mentions as a pill that centres the map on the
// Moyen where it is now. A Moyen deleted, or that the reader's map does not show: its name in
// bold, without action.
export function MessageText({
	text,
	mentions = [],
}: {
	text: string
	mentions?: readonly MessageMention[]
}) {
	const { t } = useTranslation()
	const actions = useMessageLocationActions()
	const segments = mentionSegments(text, mentions)
	return (
		<span className="whitespace-pre-wrap">
			{segments.map((segment, index) => {
				const key = `${index}:${segment.assetId ?? ''}`
				const { assetId } = segment
				if (!assetId) return <span key={key}>{segment.text}</span>
				if (!canShowMentionedAsset(actions, assetId)) {
					return (
						<strong key={key} className="font-semibold">
							{segment.text}
						</strong>
					)
				}
				return (
					<button
						key={key}
						type="button"
						aria-label={t('workspace.messages.mentionShow', {
							name: segment.text.replace(/^@/, ''),
						})}
						onClick={() => actions?.centerOnAsset?.(assetId)}
						className="mx-0.5 inline rounded-md bg-background px-1.5 font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
					>
						{segment.text}
					</button>
				)
			})}
		</span>
	)
}

// A sent Message's text and place. The text is left out when it only repeats the place's
// label. A send still pending shows its text alone.
export function MessageBody({
	text,
	message,
}: {
	text: string
	message: { location: MessageLocation | null; mentions: MessageMention[] } | null
}) {
	const location = message?.location ?? null
	const shownText = isMessageLocationLabel(text, location) ? '' : text
	return (
		<>
			{shownText ? <MessageText text={shownText} mentions={message?.mentions} /> : null}
			{location ? <MessageLocationCard location={location} /> : null}
		</>
	)
}

// The map bubble's text. A place sent alone reads as a pin and its name; a text of its
// own keeps the name of its place after it. No mention there opens the map: it is a preview.
export type MapBubbleText = LocationPreviewSource & { attachments?: MessageAttachment[] }

export function MapBubbleBody({ message }: { message: MapBubbleText }) {
	const { t } = useTranslation()
	const location = message.location ?? null
	const text = messagePreviewText(message, t)
	if (!location) return text
	const alone = isMessageLocationLabel(message.text, location)
	return (
		<>
			{alone ? null : `${text} `}
			<span className="inline-flex max-w-full items-center gap-1 align-bottom font-medium">
				<MapPin className="size-3.5 shrink-0" aria-hidden />
				<span className="truncate">
					{alone ? text : locationShortName(location, t('workspace.messages.location.self'))}
				</span>
			</span>
		</>
	)
}
