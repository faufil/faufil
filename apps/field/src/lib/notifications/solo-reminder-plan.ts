import type { TFunction } from 'i18next'

import {
	type ReminderPlan,
	alarmNotificationIds,
	reminderNotificationId,
	triggerTimes,
} from '../solo-outing-schedule'
import { dismissDisplayed, logPendingTriggers } from './reminder-health'
import { pruneOldAlarmChannels } from './solo-alarm-channel'
import {
	cancelSoloNotifications,
	ensureSoloOutingChannels,
	scheduleSoloAlarm,
	scheduleSoloReminder,
} from './solo-outing'

// Puts a Sortie en solo's local triggers in step with its plan.
interface PlanArgs {
	plan: ReminderPlan
	operationId: string
	outingId: string
	endPending: boolean
	t: TFunction
	isCancelled: () => boolean
	onResults: (results: boolean[]) => void
}

async function scheduleReminder(
	args: PlanArgs,
	atMs: number | null,
	actionTitle: string,
): Promise<boolean[]> {
	const { plan, operationId, outingId, t } = args
	const id = reminderNotificationId(outingId)
	if (atMs === null) {
		await cancelSoloNotifications([id])
		return []
	}
	if (args.isCancelled()) return []
	const isEnd = plan.kind === 'end'
	return [
		await scheduleSoloReminder({
			owner: { operationId, soloOutingId: outingId },
			id,
			atMs,
			title: t(isEnd ? 'field.soloOuting.endReminderTitle' : 'field.soloOuting.reminderTitle'),
			body: t(isEnd ? 'field.soloOuting.endReminderBody' : 'field.soloOuting.reminderBody'),
			actionTitle: isEnd ? t('field.soloOuting.continue') : actionTitle,
		}),
	]
}

async function scheduleAlarms(
	args: PlanArgs,
	alarmAtMs: readonly (number | undefined)[],
	actionTitle: string,
	alarmChannelId: Parameters<typeof scheduleSoloAlarm>[1],
): Promise<boolean[]> {
	const { operationId, outingId, t } = args
	const results: boolean[] = []
	for (const [i, id] of alarmNotificationIds(outingId).entries()) {
		const atMs = alarmAtMs[i]
		if (args.isCancelled() || atMs === undefined) continue
		results.push(
			await scheduleSoloAlarm(
				{
					owner: { operationId, soloOutingId: outingId },
					id,
					atMs,
					title: t('field.soloOuting.alarmTitle'),
					body: t('field.soloOuting.alarmBody'),
					actionTitle,
				},
				alarmChannelId,
			),
		)
	}
	return results
}

export async function planReminders(args: PlanArgs): Promise<void> {
	if (args.isCancelled()) return
	const { plan, outingId, t } = args
	const ids = [reminderNotificationId(outingId), ...alarmNotificationIds(outingId)]
	if (args.endPending) {
		await cancelSoloNotifications(ids)
		return
	}
	const alarmChannelId = await ensureSoloOutingChannels(t)
	const now = Date.now()
	// A deadline still ahead makes whatever is on screen outdated.
	if (plan.reminderAt.getTime() > now) await dismissDisplayed(ids)
	const times = triggerTimes(plan, now)
	const actionTitle = t('field.soloOuting.allGood')
	const results = [
		...(await scheduleReminder(args, times.reminderAtMs, actionTitle)),
		...(await scheduleAlarms(args, times.alarmAtMs, actionTitle, alarmChannelId)),
	]
	if (args.isCancelled()) return
	await pruneOldAlarmChannels(alarmChannelId)
	args.onResults(results)
	await logPendingTriggers(`planned for ${plan.reminderAt.toISOString()}`)
}
