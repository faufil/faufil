// What a push turns into on the phone, whichever way it arrived: `startPush`'s foreground
// receiver, or FCM's background handler (index.js). Both share the dedup state below.
import { OPERATION_OPENED_CODE } from '@faufil/domain'

import { scheduleSosReminder, settleAlertNotification } from './alert-follow-up'
import { type OperationOpenedDeps, operationOpenedShows } from './operation-opened'
import {
	type PushPayload,
	createLogEntryDedup,
	parsePushPayload,
	pushNotificationContent,
} from './push-payload'
import { type WrittenContentDeps, displayWrittenPush } from './push-written-content'
import { notificationKeySeenBefore } from './shown-notification-keys'
import { type TripEvent, tripEventShows } from './trip-sequence'

// The family, not the render mode, picks the channel (`displayPush`).
export interface PushMessageDeps extends WrittenContentDeps {
	isSuppressed?: (target: string) => boolean // Its tab is on screen: show nothing
	operationOpened?: OperationOpenedDeps
}

let logEntryDedup = createLogEntryDedup()
function resetLogEntryDedup(): void {
	logEntryDedup = createLogEntryDedup()
}

export async function handlePushMessage(raw: string, deps: PushMessageDeps): Promise<void> {
	const payload = parsePushPayload(raw)
	if (!payload) return
	// `alert` and `critical` render a notification here; `silent-refresh` is handled elsewhere.
	if (payload.renderMode === 'silent-refresh') return
	// `logEntryId` idempotency: skip a push already shown. An arrival, an Alerte
	// or a Message keys on its `collapseKey` instead, shared with the app's own detection and
	// polls, which carry no Journal id.
	const seen = payload.collapseKey
		? notificationKeySeenBefore(payload.collapseKey)
		: logEntryDedup.seenBefore(payload.logEntryId)
	if (seen) return
	if (!(await followsItsSequence(payload))) return
	if (!(await operationOpenedShows(payload, deps.operationOpened))) return
	const content = pushNotificationContent(payload, deps.translate)
	if (shownOnSomeTab(payload) && deps.isSuppressed?.(String(content.data.target))) return
	// Under its display key, it replaces the Alerte's or the trip's notification. Always
	// a stable id, so the server's late text replaces the categorical one.
	const id = payload.displayKey ?? payload.collapseKey ?? `entry-${payload.logEntryId}`
	await displayWrittenPush(payload, content, id, deps)
	if (payload.code === 'ALERT_RAISED' && payload.family === 'sos' && payload.alertId) {
		await scheduleSosReminder({ alertId: payload.alertId, ...content }).catch(deps.onError)
	}
}

const TRIP_EVENT_BY_CODE: Record<string, TripEvent> = {
	POI_ASSIGNMENT_CREATED: 'destination',
	POI_ASSIGNMENT_UNASSIGNED: 'withdrawn',
	POI_ASSIGNMENT_ARRIVED: 'arrival',
}

// An Alerte taken in charge or closed settles it first (shown or not). A late arrival or
// withdrawal of a dispatch a newer destination replaced shows nothing.
async function followsItsSequence(payload: PushPayload): Promise<boolean> {
	const settles = payload.code === 'ALERT_ACKNOWLEDGED' || payload.code === 'ALERT_CLOSED'
	if (settles && payload.alertId) await settleAlertNotification(payload.alertId)
	const tripEvent = TRIP_EVENT_BY_CODE[payload.code]
	if (tripEvent && payload.dispatchId) return tripEventShows(tripEvent, payload.dispatchId)
	return true
}

// Drops a push whose tab is on screen. No tab shows a lifted SOS, and an opening is about
// its Operation, which may not be the one on screen.
function shownOnSomeTab(payload: { code: string }): boolean {
	return payload.code !== 'SOS_LIFTED' && payload.code !== OPERATION_OPENED_CODE
}

// Test-only: module state otherwise leaks between tests that replay the same `logEntryId`.
export function resetPushMessageDedupForTests(): void {
	resetLogEntryDedup()
}
