import {
	ALARM_REPEAT_COUNT,
	alarmNotificationIds,
	alarmTimes,
	effectiveSchedule,
	planReminders,
	triggerTimes,
} from './solo-outing-schedule'

const T0 = new Date('2026-12-20T10:00:00Z')
const at = (minutes: number) => new Date(T0.getTime() + minutes * 60_000)

const outing = {
	id: 'o1',
	plannedEndAt: at(240),
	checkInIntervalMinutes: 60,
	graceMinutes: 5,
	nextCheckInDueAt: at(60),
	noNetworkUntil: null,
	lastCheckInAt: null,
}

describe('planReminders', () => {
	it('asks at the deadline and rings after the grace delay', () => {
		const plan = planReminders(outing)
		expect(plan.kind).toBe('check-in')
		expect(plan.reminderAt).toEqual(at(60))
		expect(plan.alarmAt).toEqual(at(65))
	})

	it('says the Sortie is over when the deadline is the planned end', () => {
		const plan = planReminders({ ...outing, nextCheckInDueAt: at(240) })
		expect(plan.kind).toBe('end')
	})

	it('shifts the reminders by an announced absence of network', () => {
		const plan = planReminders({ ...outing, noNetworkUntil: at(150) })
		expect(plan.reminderAt).toEqual(at(150))
		expect(plan.alarmAt).toEqual(at(155))
	})

	it('ignores an announced absence that ends before the deadline', () => {
		const plan = planReminders({ ...outing, noNetworkUntil: at(30) })
		expect(plan.reminderAt).toEqual(at(60))
	})

	it('moves the deadline on a Check-in answered offline and not delivered yet', () => {
		const plan = planReminders(outing, at(58))
		expect(plan.reminderAt).toEqual(at(118))
		expect(plan.alarmAt).toEqual(at(123))
	})

	it('caps the next deadline at the planned end after an offline Check-in', () => {
		const plan = planReminders({ ...outing, nextCheckInDueAt: at(200) }, at(200))
		expect(plan.kind).toBe('end')
		expect(plan.reminderAt).toEqual(at(240))
	})

	it('lets an offline Check-in end an announced absence, like the server does', () => {
		const result = effectiveSchedule({ ...outing, noNetworkUntil: at(150) }, at(58))
		expect(result.noNetworkUntil).toBeNull()
	})

	it('trusts the server once its last Check-in is at least as recent as the local one', () => {
		const synced = { ...outing, lastCheckInAt: at(58), nextCheckInDueAt: at(120) }
		expect(planReminders(synced, at(58)).reminderAt).toEqual(at(120))
	})
})

describe('alarm repeats', () => {
	it('rings a minute apart, with one stable id per ring', () => {
		const plan = planReminders(outing)
		const times = alarmTimes(plan)
		expect(times).toHaveLength(ALARM_REPEAT_COUNT)
		expect(times[1]).toEqual(at(66))
		expect(new Set(alarmNotificationIds('o1')).size).toBe(ALARM_REPEAT_COUNT)
	})
})

describe('triggerTimes', () => {
	const plan = planReminders(outing)

	it('keeps the planned instants before the deadline', () => {
		const times = triggerTimes(plan, at(10).getTime())
		expect(times.reminderAtMs).toBe(at(60).getTime())
		expect(times.alarmAtMs[0]).toBe(at(65).getTime())
	})

	it('asks right away inside the grace delay, the alarm keeping its time', () => {
		const times = triggerTimes(plan, at(62).getTime())
		expect(times.reminderAtMs).toBe(at(62).getTime() + 2_000)
		expect(times.alarmAtMs[0]).toBe(at(65).getTime())
	})

	it('rings right away once the grace delay is over', () => {
		const times = triggerTimes(plan, at(90).getTime())
		expect(times.reminderAtMs).toBeNull()
		expect(times.alarmAtMs).toHaveLength(ALARM_REPEAT_COUNT)
		expect(times.alarmAtMs[0]).toBe(at(90).getTime() + 2_000)
		expect(times.alarmAtMs[1]).toBe(at(91).getTime() + 2_000)
	})
})
