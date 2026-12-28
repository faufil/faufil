import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'

import type { BubblePlacement } from './message-map-bubble'
import { MessageTime, formatWrittenAtMention } from './message-written-at'
import {
	formatMessageTime,
	isFromField,
	resolveMessagePositionDisplay,
} from './messages-panel-helpers'
import { isPositionTimeShown } from './messages-read-helpers'
import type { MessageRow } from './messages-row-types'

// " · position à 10:09" past a 5-minute gap. Compared with when the
// message was written when that is known: a late message would otherwise always say
// both for the same reason.
function positionTimeSuffix(
	message: { createdAt: Date | string; writtenAt?: Date | string | null },
	capturedAt: Date | string,
	t: TFunction,
	language: string,
): string {
	if (!isPositionTimeShown(message.writtenAt ?? message.createdAt, capturedAt)) return ''
	const time = formatMessageTime(capturedAt, language)
	return ` · ${t('workspace.messages.positionCapturedAt', { time })}`
}

// What follows the time in the fil: the position suffix, or " · sans position" for a
// field message without one.
function formatPositionSuffix(message: MessageRow, t: TFunction, language: string): string {
	const position = resolveMessagePositionDisplay(message, isFromField(message))
	if (position.kind === 'noPosition') return ` · ${t('workspace.messages.noPosition')}`
	if (position.kind === 'positioned')
		return positionTimeSuffix(message, position.capturedAt, t, language)
	return ''
}

// "10:23", "10:23 · Écrit à 08:02", then the position suffix above.
export function formatMessageMeta(message: MessageRow, t: TFunction, language: string): string {
	const time = formatMessageTime(message.createdAt, language)
	const mention = formatWrittenAtMention(message.createdAt, message.writtenAt, t, language)
	return `${time}${mention ? ` · ${mention}` : ''}${formatPositionSuffix(message, t, language)}`
}

// `formatMessageMeta` as rendered: the time carries its writing-time tooltip.
export function MessageMeta({ message, prefix = '' }: { message: MessageRow; prefix?: string }) {
	const { t, i18n } = useTranslation()
	return (
		<>
			{prefix}
			<MessageTime receivedAt={message.createdAt} writtenAt={message.writtenAt} />
			{formatPositionSuffix(message, t, i18n.language)}
		</>
	)
}

// The map bubble's header after its time: why the bubble is docked, or how old the
// position is.
export function formatMapBubbleSuffix(
	message: {
		createdAt: Date | string
		writtenAt?: Date | string | null
		capturedAt: Date | string | null
	},
	placement: BubblePlacement,
	t: TFunction,
	language: string,
): string {
	if (placement === 'noPosition') return ` · ${t('workspace.messages.noPosition')}`
	if (placement === 'outOfView') return ` · ${t('workspace.messages.outOfView')}`
	return message.capturedAt ? positionTimeSuffix(message, message.capturedAt, t, language) : ''
}
