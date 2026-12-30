import { URGENT_CLOCK_BADGE } from './notification-badge'
import { notifyKitProvider } from './notify-kit-provider'
import { ensureAlarmChannel } from './solo-alarm-channel'

// The Sortie en solo's local reminders. Two channels: the question
// ("Tout va bien ?") alerts like a message; the alarm rings, with vibration, until answered.
// Local triggers: they fire with no network and with the app closed.
const provider = notifyKitProvider

type Translate = (key: string) => string

export const SOLO_REMINDER_CHANNEL_ID = 'solo-reminder-v2' // The sounding one
// What the "Tout va bien" button reports back through `data.action`.
export const SOLO_CHECK_IN_ACTION_ID = 'solo-check-in'

// Names one fired notification: a trigger id is reused from one Check-in to the next, its
// instant is not. Read back on a press to tell one press seen twice from two presses.
export function soloPressKey(id: string, atMs: number): string {
	return `${id}@${atMs}`
}

// Answers the channel the alarm is to be scheduled on.
export async function ensureSoloOutingChannels(t: Translate): Promise<string> {
	await provider.ensureChannel({
		id: SOLO_REMINDER_CHANNEL_ID,
		name: t('field.soloOuting.reminderChannelName'),
		replaces: ['solo-reminder'],
	})
	return ensureAlarmChannel(provider, t('field.soloOuting.alarmChannelName'))
}

// What a trigger says about the Sortie it belongs to: read back on a button press, and to
// cancel the triggers of a Sortie that is over.
export interface SoloOwner {
	operationId: string
	soloOutingId: string
}

interface SoloNotificationContent {
	owner: SoloOwner
	id: string
	atMs: number
	title: string
	body: string
	actionTitle: string
}

export async function scheduleSoloReminder(content: SoloNotificationContent): Promise<boolean> {
	return provider.scheduleNotification({
		id: content.id,
		title: content.title,
		body: content.body,
		atMs: content.atMs,
		channelId: SOLO_REMINDER_CHANNEL_ID,
		largeIcon: URGENT_CLOCK_BADGE, // The amber badge, the channel stays
		data: { target: 'Me', ...content.owner, pressKey: soloPressKey(content.id, content.atMs) },
		action: { id: SOLO_CHECK_IN_ACTION_ID, title: content.actionTitle },
	})
}

export async function scheduleSoloAlarm(
	content: SoloNotificationContent,
	channelId: string,
): Promise<boolean> {
	return provider.scheduleNotification({
		id: content.id,
		title: content.title,
		body: content.body,
		atMs: content.atMs,
		channelId,
		largeIcon: URGENT_CLOCK_BADGE,
		data: { target: 'Me', ...content.owner, pressKey: soloPressKey(content.id, content.atMs) },
		action: { id: SOLO_CHECK_IN_ACTION_ID, title: content.actionTitle },
		alarm: true,
	})
}

export async function cancelSoloNotifications(ids: readonly string[]): Promise<void> {
	await Promise.all(ids.map((id) => provider.cancelNotification(id)))
}

// The triggers of this Operation that no running Sortie owns: one ended from the PC while the
// app was closed keeps its own until here. Another Operation's triggers are left alone.
export async function cancelStaleSoloNotifications(
	operationId: string,
	outingId: string | null,
): Promise<void> {
	const scheduled = await provider.getScheduledNotifications()
	await cancelSoloNotifications(
		scheduled
			.filter(
				({ id, data }) =>
					id.startsWith('solo-') &&
					data?.operationId === operationId &&
					data.soloOutingId !== outingId,
			)
			.map(({ id }) => id),
	)
}

// Sign-out and local wipe: nothing of the previous session may ring.
export async function cancelAllSoloNotifications(): Promise<void> {
	const scheduled = await provider.getScheduledNotifications()
	await cancelSoloNotifications(
		scheduled.map(({ id }) => id).filter((id) => id.startsWith('solo-')),
	)
}
