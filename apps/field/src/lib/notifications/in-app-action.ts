import AsyncStorage from '@react-native-async-storage/async-storage'

import { IN_APP_ACTIONS, type NotificationAction, isNotificationAction } from '@faufil/domain'

import { str } from './notification-answer'
import type { NotificationData } from './types'

// « Prendre en charge », « Je suis arrivé », « Carte », « Itinéraire »: the button opens the
// app, which does the gesture. Pressed with the app in the background or closed, it is kept here
// until the Operation it names is on screen; pressed twice in a row, it counts once.
export const IN_APP_ACTION_STORAGE_KEY = 'faufil-field-notification-action'

// A press older than this is not done any more: the person has moved on.
const KEPT_FOR_MS = 10 * 60_000
const SAME_PRESS_MS = 10_000

export interface InAppAction {
	action: Exclude<NotificationAction, 'accept' | 'reply'>
	key: string
	at: number
	operationId?: string
	alertId?: string
	dispatchId?: string
	logEntryId?: string
}

let pending: InAppAction | null = null
const recent = new Map<string, number>()
const listeners = new Set<() => void>()

// The same notification and the same button: one press, whichever door it came through.
export function pressKey(data: NotificationData): string {
	const id = str(data.notificationId) ?? str(data.logEntryId) ?? str(data.target) ?? ''
	return `${id}:${String(data.action)}`
}

// Seen within the last seconds: a second tap, or the same press reported twice.
export function isRepeatPress(key: string, now = Date.now()): boolean {
	const last = recent.get(key)
	recent.set(key, now)
	return last !== undefined && now - last < SAME_PRESS_MS
}

export function inAppActionOf(
	data: NotificationData | undefined,
	now = Date.now(),
): InAppAction | null {
	const action = data?.action
	if (!data || !isNotificationAction(action) || !IN_APP_ACTIONS.has(action)) return null
	return {
		action: action as InAppAction['action'],
		key: pressKey(data),
		at: now,
		operationId: str(data.operationId),
		alertId: str(data.alertId),
		dispatchId: str(data.dispatchId),
		logEntryId: str(data.logEntryId),
	}
}

export async function keepInAppAction(data: NotificationData | undefined): Promise<void> {
	const kept = inAppActionOf(data)
	if (!kept || isRepeatPress(kept.key, kept.at)) return
	pending = kept
	for (const listener of listeners) listener()
	await AsyncStorage.setItem(IN_APP_ACTION_STORAGE_KEY, JSON.stringify(kept)).catch(() => {})
}

export async function peekInAppAction(now = Date.now()): Promise<InAppAction | null> {
	if (!pending) {
		try {
			const raw = await AsyncStorage.getItem(IN_APP_ACTION_STORAGE_KEY)
			pending = raw ? (JSON.parse(raw) as InAppAction) : null
		} catch {
			pending = null
		}
	}
	if (pending && now - pending.at > KEPT_FOR_MS) await clearInAppAction()
	return pending
}

export async function clearInAppAction(): Promise<void> {
	pending = null
	await AsyncStorage.removeItem(IN_APP_ACTION_STORAGE_KEY).catch(() => {})
}

export function onInAppAction(listener: () => void): () => void {
	listeners.add(listener)
	return () => {
		listeners.delete(listener)
	}
}

// Test-only.
export function resetInAppActionsForTests(): void {
	pending = null
	recent.clear()
}
