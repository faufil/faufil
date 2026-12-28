import { formatDistanceMeters } from '@faufil/domain'
import { formatAge } from '@faufil/i18n'

import type { BetweenLink, BetweenMode } from './between-assets-model'
import { formatTravelDuration } from './travel-duration'

type Translate = (key: string, options?: Record<string, unknown>) => string

const STATE_KEY = {
	pending: null,
	noRoute: 'workspace.map.measure.noRoute',
	noPath: 'workspace.map.measure.noPath',
	unavailable: 'workspace.map.measure.unavailable',
} as const

// The oldest position of the two ends: « Vu il y a … » speaks of the one that lags.
function staleSince(link: BetweenLink): Date | undefined {
	const seen = [link.from, link.to].filter((end) => end.stale).map((end) => end.seenAt)
	return seen.reduce<Date | undefined>(
		(old, at) => (!old || (at && at < old) ? at : old),
		undefined,
	)
}

// What a line between two Moyens says, in the list and on the map. `muted`: grey,
// the value comes from a position that is no longer up to date, or there is no value.
export function betweenLinkText(
	t: Translate,
	mode: BetweenMode,
	link: BetweenLink,
	locale: string,
	now: number,
): { text: string; muted: boolean; title: string | undefined } {
	if (link.state !== 'ok' || link.value == null) {
		const key = link.state === 'ok' ? null : STATE_KEY[link.state]
		return { text: key ? t(key) : '…', muted: true, title: undefined }
	}
	const text =
		mode === 'travel'
			? formatTravelDuration(t, link.value)
			: formatDistanceMeters(link.value, locale)
	const since = link.stale ? staleSince(link) : undefined
	const titles = [
		since &&
			t('workspace.moyenLine.lastSeen', {
				age: formatAge(t, Math.round((now - since.getTime()) / 1000)),
			}),
		link.slopeIgnored && t('workspace.map.measure.slopeIgnored'),
		link.avoidIgnored && t('workspace.map.measure.avoidIgnored'),
	].filter((title): title is string => !!title)
	return { text, muted: link.stale, title: titles.length > 0 ? titles.join(' · ') : undefined }
}
