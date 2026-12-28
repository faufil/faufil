import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'

import { isWrittenAtShown } from '@faufil/domain'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

import { formatMessageTime } from './messages-panel-helpers'

function isSameLocalDay(a: Date, b: Date): boolean {
	return a.toDateString() === b.toDateString()
}

function formatShortDate(date: Date, language: string): string {
	return new Intl.DateTimeFormat(language, { day: '2-digit', month: '2-digit' }).format(date)
}

// « Écrit à 14:02 », or « Écrit le 22/12 à 23:50 » when `at` falls on another
// day than `other`. Same shape for « Reçu à ».
export function formatWrittenOrReceived(
	kind: 'written' | 'received',
	at: Date | string,
	other: Date | string,
	t: TFunction,
	language: string,
): string {
	const date = new Date(at)
	const time = formatMessageTime(date, language)
	if (isSameLocalDay(date, new Date(other))) return t(`workspace.messages.${kind}At`, { time })
	return t(`workspace.messages.${kind}On`, { date: formatShortDate(date, language), time })
}

// The mention a late message carries after its arrival time, `null` without
// a gap worth showing (`isWrittenAtShown`).
export function formatWrittenAtMention(
	receivedAt: Date | string,
	writtenAt: Date | string | null | undefined,
	t: TFunction,
	language: string,
): string | null {
	if (!writtenAt || !isWrittenAtShown(receivedAt, writtenAt)) return null
	return formatWrittenOrReceived('written', writtenAt, receivedAt, t, language)
}

// Both times, one per line, for the tooltip.
export function WrittenAndReceived({
	receivedAt,
	writtenAt,
}: {
	receivedAt: Date | string
	writtenAt: Date | string
}) {
	const { t, i18n } = useTranslation()
	return (
		<span className="flex flex-col">
			<span>{formatWrittenOrReceived('written', writtenAt, receivedAt, t, i18n.language)}</span>
			<span>{formatWrittenOrReceived('received', receivedAt, writtenAt, t, i18n.language)}</span>
		</span>
	)
}

// « 17:31 », or « 17:31 · Écrit à 14:02 » with a tooltip giving both times,
// opened on hover and on keyboard focus.
export function MessageTime({
	receivedAt,
	writtenAt,
}: {
	receivedAt: Date | string
	writtenAt?: Date | string | null
}) {
	const { t, i18n } = useTranslation()
	const time = formatMessageTime(receivedAt, i18n.language)
	const mention = formatWrittenAtMention(receivedAt, writtenAt, t, i18n.language)
	if (!writtenAt || !mention) return <>{time}</>
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<span
					// biome-ignore lint/a11y/noNoninteractiveTabindex: the tooltip must open on keyboard focus
					tabIndex={0}
					className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
				>
					{`${time} · ${mention}`}
				</span>
			</TooltipTrigger>
			<TooltipContent>
				<WrittenAndReceived receivedAt={receivedAt} writtenAt={writtenAt} />
			</TooltipContent>
		</Tooltip>
	)
}
