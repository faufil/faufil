import { formatAge } from '@faufil/i18n'

import type { SoloChip } from '@/lib/moyen-secondary-line'

import type { SoloOutingRow } from './alert-presentation'

export const seconds = (ms: number) => Math.max(0, Math.round(ms / 1000))

export const clock = (date: Date, language: string) =>
	date.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' })

// The Sortie en solo in one sentence, tooltip of the card's chip and of the
// compact row.
export function soloOutingTitle(
	t: (key: string, options?: Record<string, unknown>) => string,
	outing: SoloOutingRow,
	chip: SoloChip,
	language: string,
): string {
	if (chip.state === 'noNetwork') {
		return t('workspace.soloOuting.tipNoNetwork', {
			time: clock(chip.until, language),
			// The French sentence spells the time « 11 h 27 ».
			hour: chip.until.getHours(),
			minute: String(chip.until.getMinutes()).padStart(2, '0'),
		})
	}
	const dueAt = new Date(outing.nextCheckInDueAt)
	if (chip.state === 'ok') {
		return t('workspace.soloOuting.tipOk', {
			remaining: formatAge(t, seconds(chip.remainingMs)),
			time: clock(dueAt, language),
			minutes: outing.checkInIntervalMinutes,
			end: clock(new Date(outing.plannedEndAt), language),
		})
	}
	return t('workspace.soloOuting.tipGrace', {
		time: clock(dueAt, language),
		until: clock(new Date(dueAt.getTime() + outing.graceMinutes * 60_000), language),
	})
}
