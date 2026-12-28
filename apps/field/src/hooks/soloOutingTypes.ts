import type { ScheduledOuting } from '../lib/solo-outing-schedule'
import type { SoloStartFailure } from '../lib/solo-start'
import type { SoloExtendApi } from './useSoloExtend'
import type { SoloReminders } from './useSoloReminders'

export interface SoloStartInput {
	plannedDurationMinutes: number
	checkInIntervalMinutes: number
	graceMinutes: number
}

export type AnnounceFailure = 'unreachable' | 'check-in-pending'

export interface SoloOutingApi extends SoloReminders, SoloExtendApi {
	// False while the Operation does not allow Sorties en solo, or once the server answered
	// that this crew member holds no Moyen: no entry point at all.
	enabled: boolean
	defaults: { checkInIntervalMinutes: number; graceMinutes: number }
	outing: ScheduledOuting | null
	// The next question on this phone (after an absence or a local Check-in); is it the end?
	nextReminderAt: Date | null
	nextReminderKind: 'check-in' | 'end' | null
	// When the alarm starts if nobody answers, and the announced absence still holding.
	alarmAt: Date | null
	noNetworkUntil: Date | null
	// A Check-in or an end held, not delivered yet; a Sortie ended by the closure.
	checkInPending: boolean
	endQueued: boolean
	endedByClosure?: boolean
	// Why the last start failed, for the message under the form.
	startFailure: SoloStartFailure | null
	announceFailed: AnnounceFailure | null
	start: (input: SoloStartInput) => Promise<boolean>
	checkIn: () => Promise<void>
	announceNoNetwork: (durationMinutes: number) => Promise<boolean>
	end: () => Promise<void>
}
