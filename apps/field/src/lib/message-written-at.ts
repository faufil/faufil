import { isWrittenAtShown } from '@faufil/domain'
import type { TFunction } from 'i18next'

import { formatLocaleTime } from './format-locale-date'

// The App Terrain side of the written-at time: same 2-minute rule (`isWrittenAtShown`), same
// wording as the App Coordination, in the app's own language (format-locale-date.ts).

function formatShortDate(language: string, date: Date): string {
	return new Intl.DateTimeFormat(language, { day: '2-digit', month: '2-digit' }).format(date)
}

// « Écrit à 14:02 », or « Écrit le 22/12 à 23:50 » when `at` falls on another day than
// `other`. Same shape for « Reçu à ».
export function formatWrittenOrReceived(
	kind: 'written' | 'received',
	at: Date,
	other: Date,
	language: string,
	t: TFunction,
): string {
	const time = formatLocaleTime(language, at)
	if (at.toDateString() === other.toDateString()) return t(`field.messages.${kind}At`, { time })
	return t(`field.messages.${kind}On`, { date: formatShortDate(language, at), time })
}

// The mention after the arrival time, null without a gap worth showing.
export function formatWrittenAtMention(
	receivedAt: Date,
	writtenAt: Date | null | undefined,
	language: string,
	t: TFunction,
): string | null {
	if (!writtenAt || !isWrittenAtShown(receivedAt, writtenAt)) return null
	return formatWrittenOrReceived('written', writtenAt, receivedAt, language, t)
}
