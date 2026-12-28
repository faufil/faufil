import type { TFunction } from 'i18next'

import { dayLabel } from '../files-tab-helpers'

interface JoinLinkMetaInput {
	createdByName: string | null
	createdByEmail: string | null
	createdAt: Date | string
	joinedCount: number
}

// "Créé par Camille Martin, aujourd'hui 16:40 · 6 arrivées" under an
// active QR code. Without a name, the e-mail; without an author, the date alone.
export function joinLinkMeta(
	link: JoinLinkMetaInput,
	t: TFunction,
	locale: string | undefined,
	now: Date = new Date(),
): string {
	const createdAt = new Date(link.createdAt)
	const time = new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(createdAt)
	const label = dayLabel(createdAt, now)
	const day = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' })
	const when =
		label.kind === 'date'
			? `${day.format(createdAt)} ${time}`
			: t(`operationJoinLinks.${label.kind}At`, { time })
	const author = link.createdByName || link.createdByEmail
	const created = author ? t('operationJoinLinks.createdByAt', { name: author, when }) : when
	const arrivals =
		link.joinedCount === 0
			? t('operationJoinLinks.noArrivals')
			: t('operationJoinLinks.arrivals', { count: link.joinedCount })
	return `${created} · ${arrivals}`
}
