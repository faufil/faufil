// What a push turns into on the phone, whichever way it arrived: the
// foreground receiver of `startPush`, or FCM's background handler (registered in index.js,
// the app closed or in the background). Both run in the same JS context once the app is up,
// so they share the dedup state below.
import { scheduleSosReminder, settleAlertNotification } from './alert-follow-up'
import {
	type PushPayload,
	createLogEntryDedup,
	parsePushPayload,
	pushNotificationContent,
} from './push-payload'
import { type WrittenContentDeps, displayWrittenPush } from './push-written-content'
import { notificationKeySeenBefore } from './shown-notification-keys'
import { type TripEvent, tripEventShows } from './trip-sequence'

// The family, not the render mode, picks the channel (`displayPush`). The text.
export interface PushMessageDeps extends WrittenContentDeps {
	// The tab the notification opens is on screen: record the event, show nothing.
	isSuppressed?: (target: string) => boolean
}

let logEntryDedup = createLogEntryDedup()
function resetLogEntryDedup(): void {
	logEntryDedup = createLogEntryDedup()
}

// Resolves once the notification is posted, or at once when there is nothing to show.
export async function handlePushMessage(raw: string, deps: PushMessageDeps): Promise<void> {
	const payload = parsePushPayload(raw)
	if (!payload) return
	// `alert` and `critical` render a notification here; `silent-refresh` is a
	// future mode handled elsewhere.
	if (payload.renderMode === 'silent-refresh') return
	// `logEntryId` idempotency: skip a push already shown. An arrival, an Alerte
	// or a Message keys on its `collapseKey` instead, shared with the app's own detection and
	// polls, which carry no Journal id.
	const seen = payload.collapseKey
		? notificationKeySeenBefore(payload.collapseKey)
		: logEntryDedup.seenBefore(payload.logEntryId)
	if (seen) return
	if (!(await followsItsSequence(payload))) return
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

// Drops a push whose tab is on screen. No tab shows a lifted SOS: with the live
// event down, that push is the only word the person gets.
function shownOnSomeTab(payload: { code: string }): boolean {
	return payload.code !== 'SOS_LIFTED'
}

// Test-only: module state otherwise leaks between tests that replay the same `logEntryId`.
export function resetPushMessageDedupForTests(): void {
	resetLogEntryDedup()
}
