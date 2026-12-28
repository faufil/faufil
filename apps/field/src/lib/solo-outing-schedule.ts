// Et §4 — what the phone schedules for a Sortie en solo. Pure: it turns
// the server's view of the Sortie (plus a Check-in answered locally and not yet delivered)
// into the local reminder times, so the rules that matter are provable without a device.
//
// The server holds the deadline; the phone only asks "Tout va bien ?" at that deadline and
// sounds an alarm if nobody answers within the grace delay. Local notifications do not
// depend on the network, which is the whole point in a dead zone.

const MINUTE_MS = 60_000

// The alarm is repeated once a minute: iOS plays a notification sound for ~30 s at most, so
// a single trigger would not ring "until answered". Android also loops its own sound.
export const ALARM_REPEAT_COUNT = 5

export interface ScheduledOuting {
	id: string
	plannedEndAt: Date
	checkInIntervalMinutes: number
	graceMinutes: number
	nextCheckInDueAt: Date
	noNetworkUntil: Date | null
	lastCheckInAt: Date | null
}

// What `field.missionContext` carries: the dates arrive as ISO strings, not `Date`s.
export interface WireOuting {
	id: string
	plannedEndAt: string
	checkInIntervalMinutes: number
	graceMinutes: number
	nextCheckInDueAt: string
	noNetworkUntil: string | null
	lastCheckInAt: string | null
}

export function parseOuting(wire: WireOuting): ScheduledOuting {
	return {
		id: wire.id,
		plannedEndAt: new Date(wire.plannedEndAt),
		checkInIntervalMinutes: wire.checkInIntervalMinutes,
		graceMinutes: wire.graceMinutes,
		nextCheckInDueAt: new Date(wire.nextCheckInDueAt),
		noNetworkUntil: wire.noNetworkUntil === null ? null : new Date(wire.noNetworkUntil),
		lastCheckInAt: wire.lastCheckInAt === null ? null : new Date(wire.lastCheckInAt),
	}
}

export type ReminderKind = 'check-in' | 'end'

export interface ReminderPlan {
	kind: ReminderKind
	// « Tout va bien ? » / « Sortie terminée ? » shows here.
	reminderAt: Date
	// The loud local alarm starts here, then repeats (`ALARM_REPEAT_COUNT` times, a minute apart).
	alarmAt: Date
}

// A Check-in answered on the phone moves the deadline right away, even while its delivery
// waits for the network: otherwise the alarm would ring over an answer already given. This
// mirrors the server's rule (`soloOuting.checkIn`): the planned end caps the next deadline
// before it, past it the usual interval applies; an announced absence of network is over.
export function effectiveSchedule(
	outing: ScheduledOuting,
	localCheckInAt: Date | null,
): { deadline: Date; noNetworkUntil: Date | null } {
	const answeredLocally =
		localCheckInAt !== null &&
		(outing.lastCheckInAt === null || localCheckInAt.getTime() > outing.lastCheckInAt.getTime())
	if (!answeredLocally) {
		return { deadline: outing.nextCheckInDueAt, noNetworkUntil: outing.noNetworkUntil }
	}
	const next = new Date(localCheckInAt.getTime() + outing.checkInIntervalMinutes * MINUTE_MS)
	const deadline =
		localCheckInAt < outing.plannedEndAt && outing.plannedEndAt < next ? outing.plannedEndAt : next
	return { deadline, noNetworkUntil: null }
}

export function planReminders(
	outing: ScheduledOuting,
	localCheckInAt: Date | null = null,
): ReminderPlan {
	const { deadline, noNetworkUntil } = effectiveSchedule(outing, localCheckInAt)
	// An announced absence of network postpones the deadline by as much (the server does the
	// same, so the phone never rings while the person said they would be out of reach).
	const reminderAt =
		noNetworkUntil !== null && noNetworkUntil > deadline ? noNetworkUntil : deadline
	return {
		kind: deadline.getTime() === outing.plannedEndAt.getTime() ? 'end' : 'check-in',
		reminderAt,
		alarmAt: new Date(reminderAt.getTime() + outing.graceMinutes * MINUTE_MS),
	}
}

// Stable notification ids: scheduling again under the same id replaces the previous trigger,
// so a re-plan never stacks reminders.
export function reminderNotificationId(outingId: string): string {
	return `solo-reminder-${outingId}`
}

export function alarmNotificationIds(outingId: string): string[] {
	return Array.from({ length: ALARM_REPEAT_COUNT }, (_, i) => `solo-alarm-${outingId}-${i}`)
}

export function alarmTimes(plan: ReminderPlan): Date[] {
	return Array.from(
		{ length: ALARM_REPEAT_COUNT },
		(_, i) => new Date(plan.alarmAt.getTime() + i * MINUTE_MS),
	)
}

// A trigger must be in the future: how soon « right away » is.
export const IMMEDIATE_LEAD_MS = 2_000

export interface TriggerTimes {
	// Null: the question is moot, the alarm already rings.
	reminderAtMs: number | null
	alarmAtMs: number[]
}

// The server keeps a missed deadline in the past until the next Check-in, so a plan made
// after it must not ask the OS for past instants (they are refused and nothing rings).
export function triggerTimes(plan: ReminderPlan, now: number): TriggerTimes {
	const soon = now + IMMEDIATE_LEAD_MS
	if (plan.alarmAt.getTime() > soon) {
		return {
			reminderAtMs: Math.max(plan.reminderAt.getTime(), soon),
			alarmAtMs: alarmTimes(plan).map((at) => at.getTime()),
		}
	}
	return {
		reminderAtMs: null,
		alarmAtMs: Array.from({ length: ALARM_REPEAT_COUNT }, (_, i) => soon + i * MINUTE_MS),
	}
}
