// The push dispatcher: `system` Journal entries from the in-process bus,
// recipients per `code` (the allowlist), their devices, a signal-minimal categorical payload
// per channel. Always dispatches (no client presence tracking); the client dedups by
// `logEntryId`. Best-effort: a transient error is dropped; a dead address is pruned.
import { isCriticalFamily, isOperationOpening, notificationFamilyOf } from '@faufil/domain'

import { sendAlertEmails } from '../alert-email'
import { reportBackgroundFailure } from '../background-task'
import { listDevicesForUsers, pruneDeviceAddress } from '../routers/device'
import { type NotificationKeys, collapseKeyFor, notificationKeysOf } from './collapse-keys'
import { type DeviceDeliveryDeps, createDeviceDelivery } from './device-delivery'
import { operationOpenedPayload } from './operation-opened-push'
import { type PersonalNoticeOf, personalNoticeFor, personalNoticePayload } from './personal-notice'
import { pushSourceBus } from './push-source'
import { type DispatchLogEntry, resolveRecipients } from './resolve-recipients'
import { sosLiftedNoticeOf } from './sos-lifted-notice'
import type { NotificationPayload, NotificationRenderMode } from './transport'
import { pushTransportsFromEnv } from './transports'

// The tab a code's notification opens, never a nominative destination. Defaults to "Me".
const NAV_TARGET_BY_CODE: Record<string, string> = {
	ASSIGNMENT_CHANGED: 'Me',
	// The Moi tab is the crew's mission/status hub; every categorical alert opens it.
	POI_ASSIGNMENT_CREATED: 'Me',
	POI_ASSIGNMENT_UNASSIGNED: 'Me',
	// Arrival, whichever door detected it.
	POI_ASSIGNMENT_ARRIVED: 'Me',
	ASSET_STATUS_CHANGED: 'Me',
	ASSET_TEAM_CHANGED: 'Me',
	// « Tournée mise à jour » opens the crew's own hub.
	TOUR_UPDATED: 'Me',
	// An Alerte reaches a Responsable on the Alertes tab, never on "Me".
	ALERT_RAISED: 'Alerts',
	ALERT_ACKNOWLEDGED: 'Alerts',
	ALERT_ESCALATED: 'Alerts',
	ALERT_CLOSED: 'Alerts',
	// The Messages tab, where the app's own Message notification leads too.
	MESSAGE_SENT: 'Messages',
}

// What rings through silent mode: the SOS and Urgent families (an
// Alerte but a low battery, an urgent Message). Everything else is `alert`.
export function renderModeFor(entry: DispatchLogEntry): NotificationRenderMode {
	return isCriticalFamily(notificationFamilyOf(entry)) ? 'critical' : 'alert'
}

// The signal-minimal, categorical payload, zero nominative data. `lookedUp`: `keysOf`'s keys.
export function buildNotificationPayload(
	entry: DispatchLogEntry,
	lookedUp: NotificationKeys = {},
): NotificationPayload {
	const { collapseKey = collapseKeyFor(entry), ...ids } = lookedUp
	const payload: NotificationPayload = {
		code: entry.code,
		operationId: entry.operationId,
		logEntryId: entry.id,
		level: entry.level,
		target: NAV_TARGET_BY_CODE[entry.code] ?? 'Me',
		renderMode: renderModeFor(entry),
		family: notificationFamilyOf(entry),
		...(collapseKey ? { collapseKey } : {}),
		...withoutUndefined(ids),
		...(entry.autoAdvance ? { autoAdvance: true } : {}),
	}
	return isOperationOpening(entry) ? operationOpenedPayload(payload) : payload
}

function withoutUndefined<T extends object>(value: T): Partial<T> {
	return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Partial<T>
}

export interface DispatcherDeps extends DeviceDeliveryDeps {
	resolveRecipients: (entry: DispatchLogEntry) => Promise<string[]>
	// Keys that need a database read (an Alerte's, a trip's). Absent: none.
	keysOf?: (entry: DispatchLogEntry) => Promise<NotificationKeys>
	// An e-mail alongside the push, for the codes that carry one. Best-effort.
	notifyByEmail?: (entry: DispatchLogEntry, recipients: string[]) => Promise<void>
	// One recipient with a payload of their own (personal-notice.ts).
	personalNoticeOf?: PersonalNoticeOf
	onError?: (error: unknown) => void
}

export interface NotificationDispatcher {
	dispatch(entry: DispatchLogEntry): Promise<void>
}

export function createNotificationDispatcher(deps: DispatcherDeps): NotificationDispatcher {
	const deliverToUsers = createDeviceDelivery(deps)
	return {
		async dispatch(entry: DispatchLogEntry): Promise<void> {
			const notice = await personalNoticeFor(entry, deps.personalNoticeOf, deps.onError)
			if (notice) {
				await deliverToUsers([notice.userId], async () =>
					personalNoticePayload(buildNotificationPayload(entry), notice),
				).catch((error) => deps.onError?.(error))
			}
			const recipients = (await deps.resolveRecipients(entry)).filter(
				(userId) => userId !== notice?.userId,
			)
			// No resolver (not on the allowlist) or no audience → nothing to do (opt-in).
			if (recipients.length === 0) return
			// Independent of devices: a Responsable with no registered phone still gets the e-mail.
			// Not awaited: an unresponsive SMTP server must never delay the push of a SOS.
			void Promise.resolve(deps.notifyByEmail?.(entry, recipients)).catch((error) =>
				deps.onError?.(error),
			)
			await deliverToUsers(recipients, async () =>
				buildNotificationPayload(entry, await deps.keysOf?.(entry)),
			)
		},
	}
}

// The production dispatcher, over the device registry.
export function createDefaultDispatcher(
	overrides: Partial<DispatcherDeps> = {},
): NotificationDispatcher {
	return createNotificationDispatcher({
		// UnifiedPush always; APNs and FCM only with their managed-tier config.
		transports: overrides.transports ?? pushTransportsFromEnv(),
		resolveRecipients: overrides.resolveRecipients ?? resolveRecipients,
		listDevices:
			overrides.listDevices ??
			((userIds) =>
				listDevicesForUsers(userIds).then((rows) =>
					rows.map((row) => ({
						channel: row.channel,
						address: row.address,
						criticalGranted: row.criticalGranted,
						appVersion: row.appVersion,
					})),
				)),
		pruneAddress: overrides.pruneAddress ?? pruneDeviceAddress,
		keysOf: overrides.keysOf ?? notificationKeysOf,
		notifyByEmail: overrides.notifyByEmail ?? sendAlertEmails,
		personalNoticeOf: overrides.personalNoticeOf ?? sosLiftedNoticeOf,
		onError: overrides.onError,
	})
}

// Subscribe the dispatcher to the `system` entries `logSystemEvent` writes (`push-source.ts`).
// Runs in the same process as the mutations (apps/api), like the MQTT→bus bridge in
// realtime.ts. Returns an unsubscribe. Fire-and-forget: a failed delivery never fails the mutation.
export function startNotificationDispatcher(
	dispatcher: NotificationDispatcher = createDefaultDispatcher(),
	onError: (error: unknown, entry: DispatchLogEntry) => void = (error, entry) =>
		reportBackgroundFailure('notifications.dispatch', { logEntryId: entry.id }, error),
): () => void {
	const handler = (entry: DispatchLogEntry) => {
		dispatcher.dispatch(entry).catch((error: unknown) => onError(error, entry))
	}
	pushSourceBus.emitter.on('entry', handler)
	return () => pushSourceBus.emitter.off('entry', handler)
}
