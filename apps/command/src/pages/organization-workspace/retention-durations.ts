import { retentionPreviewInputSchema } from '@faufil/domain'
import type { TFunction } from 'i18next'

// The choices of « Anonymiser après la clôture », in days.
export const RETENTION_CHOICES = [30, 90, 180, 365, 730] as const

const YEAR_DAYS = 365

// The bounds the server applies, for the « Autre durée » field.
export const retentionDaysSchema = retentionPreviewInputSchema.shape.retentionWindowDays

// The list shown: the fixed choices, plus the current value or the one waiting for
// confirmation when it is not one of them (a value set before, or typed in « Autre durée »).
export function retentionOptions(...extra: Array<number | null>): number[] {
	const days = new Set<number>(RETENTION_CHOICES)
	for (const value of extra) if (value !== null) days.add(value)
	return [...days].sort((a, b) => a - b)
}

// « 1 an », « 2 ans » for whole years, « 45 jours » otherwise.
export function formatRetention(days: number, t: TFunction): string {
	if (isWholeYears(days)) {
		return t('organizations.retention.years', { count: days / YEAR_DAYS })
	}
	return t('organizations.retention.days', { count: days })
}

export function isWholeYears(days: number): boolean {
	return days > 0 && days % YEAR_DAYS === 0
}
