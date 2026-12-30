// The crew member's own SOS, as the server last described it, kept on the phone
// apart from the react-query cache (like known-sos.ts). `field.missionContext` is not
// persisted, and the outbox drops the SOS once it has left: without this record a phone
// reopened with the server out of reach shows the red button, as if no SOS had gone.
// It is written the moment `alert.raiseSos` answers (outbox-send.ts), not on the next
// `field.missionContext` read: the app can be closed in between. Any later server answer
// replaces it, and stopping tracking (sign-out, leaving the Operation, wipe) forgets it.
import AsyncStorage from '@react-native-async-storage/async-storage'

import { persistKnownSosOperation } from './known-sos'
import type { OutboxTrpcClient } from './outbox-send'
import { type SosReceipt, receiptOf } from './sos-receipt'
import type { ActiveAlertView } from './sos-state'

const OWN_SOS_STORAGE_KEY = 'faufil-field-own-sos'

export interface OwnSos extends SosReceipt {
	operationId: string
	alertId: string
	acknowledged: boolean
	// When the server said so (epoch ms): an older `field.missionContext` answer loses to it.
	savedAt: number
}

export async function persistOwnSos(sos: OwnSos | null): Promise<void> {
	if (sos) {
		await AsyncStorage.setItem(OWN_SOS_STORAGE_KEY, JSON.stringify(sos))
	} else {
		await AsyncStorage.removeItem(OWN_SOS_STORAGE_KEY)
	}
}

// The outbox's send of a SOS, fast path and drain alike: the answer is kept at once, as the
// app may close before the next `field.missionContext` read.
export async function raiseAndKeepSos(
	trpcClient: OutboxTrpcClient,
	operationId: string,
): Promise<void> {
	const alert = await trpcClient.alert.raiseSos.mutate({ operationId })
	// Never throws from here: the SOS has left either way.
	try {
		await persistOwnSos({
			operationId,
			alertId: alert.id,
			acknowledged: alert.state === 'acknowledged',
			savedAt: Date.now(),
			...receiptOf(alert),
		})
	} catch {
		// Best-effort, like known-sos.ts: the next server answer writes it again.
	}
}

export async function loadOwnSos(): Promise<OwnSos | null> {
	try {
		const raw = await AsyncStorage.getItem(OWN_SOS_STORAGE_KEY)
		if (!raw) return null
		const parsed = JSON.parse(raw) as Partial<OwnSos>
		if (typeof parsed.operationId !== 'string' || typeof parsed.alertId !== 'string') return null
		return {
			operationId: parsed.operationId,
			alertId: parsed.alertId,
			acknowledged: parsed.acknowledged === true,
			savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : 0,
			...(typeof parsed.receivedAt === 'number' ? { receivedAt: parsed.receivedAt } : {}),
			...(typeof parsed.by === 'string' ? { by: parsed.by } : {}),
		}
	} catch {
		return null
	}
}

// What a server answer about the Operation's active alerts leaves to keep: its SOS, or nothing.
export function ownSosFromAlerts(
	operationId: string,
	activeAlerts: readonly ActiveAlertView[],
	savedAt: number,
): OwnSos | null {
	const alert = activeAlerts.find((candidate) => candidate.cause === 'sos')
	if (!alert) return null
	return {
		operationId,
		alertId: alert.id,
		acknowledged: alert.state === 'acknowledged',
		savedAt,
		...receiptOf(alert),
	}
}

// Stopping tracking (sign-out, leaving the Operation, wipe) forgets both SOS records.
export async function forgetSosRecords(): Promise<void> {
	await persistKnownSosOperation(null)
	await persistOwnSos(null)
}
