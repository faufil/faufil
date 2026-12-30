// The client side of a push Notification: the signal-minimal categorical
// payload (no nominative data, specifics fetched in-app) turned into a localized
// notification and deduped against the live in-app event, in pure functions.
import {
	type AlertCause,
	type NotificationFamily,
	OPERATION_OPENED_CODE,
	notificationCategoryOf,
	notificationFamilyOf,
	notificationTextStem,
	parseNotificationFamily,
} from '@faufil/domain'

import type { FamilyNotification } from '.'
import { buttonsOf } from './notification-buttons'
import { bodyOf, optionalFields } from './push-payload-fields'

export interface PushPayload {
	code: string
	operationId: string
	logEntryId: string
	level: string
	target: string
	renderMode: 'alert' | 'silent-refresh' | 'critical'
	// The arrival's key, shared with the phone's own arrival notification.
	collapseKey?: string
	// From the server, or read from the `code` when an older one sent none.
	family: NotificationFamily
	// push-payload-fields.ts. An older server sends none of them.
	displayKey?: string
	alertId?: string
	alertCause?: AlertCause
	dispatchId?: string
	autoAdvance?: boolean
}

const RENDER_MODES = new Set(['alert', 'silent-refresh', 'critical'])
const NAV_TARGETS = new Set(['Messages', 'Me', 'Map', 'Alerts'])

// Parse + validate the raw push body (a UnifiedPush message is opaque bytes). Returns null
// on anything malformed rather than throwing — a bad push must never crash the receiver.
export function parsePushPayload(raw: string): PushPayload | null {
	let value: unknown
	try {
		value = JSON.parse(raw)
	} catch {
		return null
	}
	if (typeof value !== 'object' || value === null) return null
	const record = value as Record<string, unknown>
	const { code, operationId, logEntryId, level, target, renderMode, family } = record
	if (
		typeof code !== 'string' ||
		typeof operationId !== 'string' ||
		typeof logEntryId !== 'string' ||
		typeof level !== 'string' ||
		typeof target !== 'string' ||
		typeof renderMode !== 'string' ||
		!RENDER_MODES.has(renderMode)
	) {
		return null
	}
	const renderAs = renderMode as PushPayload['renderMode']
	const payload: PushPayload = {
		code,
		operationId,
		logEntryId,
		level,
		target,
		renderMode: renderAs,
		family: parseNotificationFamily(family) ?? notificationFamilyOf({ code, level }),
	}
	return { ...payload, ...optionalFields(record) }
}

type Translate = (key: string, options?: Record<string, unknown>) => string

// The categorical, localized content for a payload, keyed off the `code` (an unknown code
// gets the generic message). `data.target` drives tap navigation, a known tab or "Me".
export function pushNotificationContent(
	payload: PushPayload,
	t: Translate,
): Omit<FamilyNotification, 'id'> {
	const target = NAV_TARGETS.has(payload.target) ? payload.target : 'Me'
	// The same stem as the server's APNs loc-keys (notification-text.ts).
	const key = notificationTextStem(payload)
	const category = notificationCategoryOf(payload)
	return {
		title: t(`field.notifications.push.${key}.title`),
		body: bodyOf(payload, key, t),
		// What a button needs: the Operation it acts in, and the Alerte or the dispatch.
		data: {
			target,
			logEntryId: payload.logEntryId,
			operationId: payload.operationId,
			...(payload.alertId ? { alertId: payload.alertId } : {}),
			...(payload.dispatchId ? { dispatchId: payload.dispatchId } : {}),
			...(payload.code === OPERATION_OPENED_CODE ? { code: payload.code } : {}), // Its tap
		},
		// « Répondre » waits for the server to say this person may write in the fil.
		...(category
			? { category, buttons: buttonsOf(category, t).filter((b) => b.id !== 'reply') }
			: {}),
		family: payload.family,
		code: payload.code,
		...(payload.autoAdvance ? { nextPoint: true } : {}),
		// An urgent Alerte (a missed Check-in, a lost signal) shows the clock, a Message its icon.
		badge: { clock: payload.family === 'urgent' && payload.code !== 'MESSAGE_SENT' },
	}
}

// `logEntryId` is the idempotency key: the same event can arrive by the live in-app channel and
// by push, and is shown once. A small bounded set; `seenBefore` records and tests in one call.
export function createLogEntryDedup(maxEntries = 200): { seenBefore(logEntryId: string): boolean } {
	const seen = new Set<string>()
	const order: string[] = []
	return {
		seenBefore(logEntryId: string): boolean {
			if (seen.has(logEntryId)) return true
			seen.add(logEntryId)
			order.push(logEntryId)
			if (order.length > maxEntries) {
				const evicted = order.shift()
				if (evicted !== undefined) seen.delete(evicted)
			}
			return false
		},
	}
}
