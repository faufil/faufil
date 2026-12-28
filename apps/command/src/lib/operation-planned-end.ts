import type { OperationStatus } from '@faufil/domain'
import type { TFunction } from 'i18next'

// Where an Operation stands against its planned end (`plannedEndAt`), for the
// header, the banner under it and the re-reading of `operation.get`. All of it follows
// the planned end, not the Palier: an Operation without one never changes here.

export const LAST_HOUR_MS = 60 * 60 * 1000
// Once the planned end has passed, how often the screen reads the Operation again. The
// closing sweep runs every 5 minutes at most, so this sees it within 30 s.
export const PAST_END_REFETCH_MS = 30_000

export interface PlannedEndOperation {
	status: OperationStatus
	plannedEndAt: string | Date | null
	closedAt: string | Date | null
}

export type PlannedEndPhase =
	| 'none' // no planned end, or not open yet
	| 'running' // open, more than an hour left
	| 'lastHour' // open, an hour or less left
	| 'pastEnd' // open, planned end passed, the sweep has not closed it yet
	| 'closedAtEnd' // closed by reaching its planned end
	| 'closed' // closed before its planned end, or without one

const ms = (value: string | Date) => new Date(value).getTime()

export function plannedEndPhase(operation: PlannedEndOperation, nowMs: number): PlannedEndPhase {
	const { status, plannedEndAt, closedAt } = operation
	if (status === 'CLOSED') {
		return plannedEndAt && closedAt && ms(closedAt) >= ms(plannedEndAt) ? 'closedAtEnd' : 'closed'
	}
	if (status !== 'ACTIVE' || !plannedEndAt) return 'none'
	const left = ms(plannedEndAt) - nowMs
	if (left <= 0) return 'pastEnd'
	return left <= LAST_HOUR_MS ? 'lastHour' : 'running'
}

// `refetchInterval` of `operation.get`. Before the planned end, one read when it is
// reached; after it, every 30 s until the Operation is closed. TanStack Query computes
// the interval again after each read, which is what moves from one to the other.
export function operationRefetchInterval(
	operation: PlannedEndOperation | null | undefined,
	nowMs: number,
): number | false {
	if (!operation || operation.status !== 'ACTIVE' || !operation.plannedEndAt) return false
	const left = ms(operation.plannedEndAt) - nowMs
	return left > 0 ? left + 1_000 : PAST_END_REFETCH_MS
}

export function formatRemaining(remainingMs: number): { hours: number; minutes: number } {
	const totalMinutes = Math.max(0, Math.ceil(remainingMs / 60_000))
	return { hours: Math.floor(totalMinutes / 60), minutes: totalMinutes % 60 }
}

const DAY_MS = 24 * 60 * 60 * 1000

// Whole calendar days from `now` to `date`, in the browser's time zone.
export function calendarDaysFrom(date: Date, now: Date): number {
	const midnight = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate())
	return Math.round((midnight(date).getTime() - midnight(now).getTime()) / DAY_MS)
}

export function formatClockTime(date: Date, language: string): string {
	return new Intl.DateTimeFormat(language, { timeStyle: 'short' }).format(date)
}

// « demain » / « aujourd'hui », or null for any other day.
export function relativeDayName(date: Date, now: Date, language: string): string | null {
	const days = calendarDaysFrom(date, now)
	if (days !== 0 && days !== 1) return null
	return new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(days, 'day')
}

// « jeudi 24 décembre »
export function formatLongDate(date: Date, language: string): string {
	return new Intl.DateTimeFormat(language, {
		weekday: 'long',
		day: 'numeric',
		month: 'long',
	}).format(date)
}

// The header's wording (07-pendant.png): « Fin à 14:33, reste 48 min », « Fin demain à 14:33,
// reste 21 h 12 min », then « Fin prévue à 14:33, clôture en cours » until the sweep closes it.
export function plannedEndLabel(
	t: TFunction,
	plannedEndAt: string | Date,
	nowMs: number,
	language: string,
): string {
	const endAt = new Date(plannedEndAt)
	const now = new Date(nowMs)
	const time = formatClockTime(endAt, language)
	if (endAt.getTime() <= nowMs) return t('operations.plannedEnd.reached', { time })
	const { hours, minutes } = formatRemaining(endAt.getTime() - nowMs)
	const left = hours
		? t('operations.plannedEnd.leftHours', { hours, minutes })
		: t('operations.plannedEnd.leftMinutes', { minutes })
	if (calendarDaysFrom(endAt, now) === 0) return t('operations.plannedEnd.today', { time, left })
	const day =
		relativeDayName(endAt, now, language) ??
		t('operations.plannedEnd.onDate', { date: formatLongDate(endAt, language) })
	return t('operations.plannedEnd.otherDay', { day, time, left })
}
