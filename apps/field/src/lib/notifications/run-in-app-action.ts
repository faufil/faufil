import { generateId } from '@faufil/domain'

import type { OutboxEntry } from '../poi-outbox'
import { classifySendFailure } from '../poi-outbox-drain'
import type { InAppAction } from './in-app-action'

// What a button that opened the app does, once its Operation is on screen. The gesture is the
// one the screen makes; the result shows on that screen, a changed event or a missing network
// in a message, never as a technical error.
export interface InAppActionDeps {
	openAlert: (logEntryId: string | null) => void
	openMap: () => void
	// « Carte » on an Alerte: the map centred on it, once the Alertes are read.
	locateAlert: (alertId: string) => Promise<void>
	// Resolves with who took the Alerte in charge (this press, or someone before it).
	acknowledge: (alertId: string) => Promise<{ acknowledgedBy: string | null }>
	userId: string | null
	settleAlert: (alertId: string) => void
	// Throws when the server cannot be asked.
	currentDispatchId: () => Promise<string | null>
	submit: (entry: OutboxEntry) => Promise<unknown>
	say: (messageKey: string) => void
}

const KEYS = {
	offline: 'field.alerts.actionFailed',
	signedOut: 'field.notifications.answer.signedOut',
	alertTaken: 'field.notifications.answer.alertTaken',
	alertChanged: 'field.notifications.answer.alertChanged',
	destinationChanged: 'field.notifications.answer.destinationChanged',
}

async function acknowledgeAlert(action: InAppAction, deps: InAppActionDeps): Promise<void> {
	deps.openAlert(action.logEntryId ?? null)
	if (!action.alertId) return
	try {
		const alert = await deps.acknowledge(action.alertId)
		deps.settleAlert(action.alertId)
		// Someone else took it first: the sheet says who.
		if (alert.acknowledgedBy && alert.acknowledgedBy !== deps.userId) deps.say(KEYS.alertTaken)
	} catch (error) {
		deps.say(failureKey(error, KEYS.alertChanged))
	}
}

// No network, an expired session, or the event itself changed.
function failureKey(error: unknown, changed: string): string {
	if ((error as { data?: { httpStatus?: number } })?.data?.httpStatus === 401) return KEYS.signedOut
	return classifySendFailure(error).kind === 'retry' ? KEYS.offline : changed
}

async function arrive(
	action: InAppAction,
	operationId: string,
	deps: InAppActionDeps,
): Promise<void> {
	deps.openMap()
	let current: string | null
	try {
		current = await deps.currentDispatchId()
	} catch (error) {
		deps.say(failureKey(error, KEYS.destinationChanged))
		return
	}
	// The trip of the notification is over or replaced: nothing to mark.
	if (!current || (action.dispatchId && action.dispatchId !== current)) {
		deps.say(KEYS.destinationChanged)
		return
	}
	await deps.submit({
		id: generateId(),
		kind: 'poi-mark-arrived',
		operationId,
		poiAssignmentId: current,
		createdAt: action.at,
		status: 'pending',
		attempts: 0,
	})
}

export async function runInAppAction(
	action: InAppAction,
	operationId: string,
	deps: InAppActionDeps,
): Promise<void> {
	switch (action.action) {
		case 'acknowledge':
			return acknowledgeAlert(action, deps)
		case 'arrived':
			return arrive(action, operationId, deps)
		case 'map':
			deps.openMap()
			if (action.alertId) await deps.locateAlert(action.alertId)
			return
		case 'route':
			deps.openMap()
			return
	}
}
