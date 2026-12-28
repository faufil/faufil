import { formatDistanceMeters } from '@faufil/domain'
import { formatAge } from '@faufil/i18n'

import type { BetweenMode } from './between-assets-model'
import type { TowardRow } from './toward-target-model'
import { formatTravelDuration } from './travel-duration'

type Translate = (key: string, options?: Record<string, unknown>) => string

// What a Moyen's row says toward a target, in the list and beside its name on the map.
// `muted`: grey, the position is no longer up to date, or there is no time.
export function towardRowText(
	t: Translate,
	mode: BetweenMode,
	row: TowardRow,
	locale: string,
	now: number,
): { text: string; muted: boolean; title: string | undefined } {
	if (row.state === 'noRoute') {
		const distance = formatDistanceMeters(row.crowMeters, locale)
		return {
			text: t('workspace.map.measure.crowDistance', { distance }),
			muted: true,
			title: undefined,
		}
	}
	if (row.state !== 'ok' || row.value == null) {
		const key = row.state === 'noPath' ? 'noPath' : 'unavailable'
		return { text: t(`workspace.map.measure.${key}`), muted: true, title: undefined }
	}
	const text =
		mode === 'travel' ? formatTravelDuration(t, row.value) : formatDistanceMeters(row.value, locale)
	const { stale, seenAt } = row.asset
	const titles = [
		stale &&
			seenAt &&
			t('workspace.moyenLine.lastSeen', {
				age: formatAge(t, Math.round((now - seenAt.getTime()) / 1000)),
			}),
		row.slopeIgnored && t('workspace.map.measure.slopeIgnored'),
		row.avoidIgnored && t('workspace.map.measure.avoidIgnored'),
	].filter((title): title is string => !!title)
	return { text, muted: stale, title: titles.length > 0 ? titles.join(' · ') : undefined }
}
