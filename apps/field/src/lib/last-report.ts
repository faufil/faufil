// The timestamp of the last *successful* position report, persisted per
// device so the mission notification's chronometer ("transmis il y a X") keeps
// counting from the last real transmission even across a failed report or a
// headless (app-terminated) invocation.
//
// Written by two independent observers of the native uploader's own `onHttp`,
// neither of them React-mount-gated: the provider's module-level listener
// (transistorsoft-provider.ts, alive as soon as the SDK is ready) and the Android
// headless task (headless-task.ts, alive when the OS restarts JS with no React tree at
// all). A device backgrounded for an hour used to leave this mark untouched the whole
// time, because the only writer was a React hook that only ran while `MainTabs` — and
// therefore an active Operation screen — was mounted. Read when rendering the
// notification, and by `resolveActiveOperationStatus` for the transmission badge.
// Same "persisted context outside React" pattern as active-operation.ts /
// mission-context.ts.
//
// The mark carries the Operation it was sent for, and is only ever read back
// for that same Operation. Read bare, a time written for another Operation would show up
// as this one's « Dernier envoi ». The Operation is the persisted active one: the same id
// the native uploader's `extras` are seeded from at cold start, so it names the Operation
// the accepted batch was actually posted for. A legacy value (a bare ISO string, written
// by older versions) has no Operation and reads as nothing.
import AsyncStorage from '@react-native-async-storage/async-storage'

import { loadActiveOperationId } from './active-operation'

const STORAGE_KEY = 'faufil-field-last-reported-at'

export interface LastReport {
	at: Date
	operationId: string
}

// What this JS process itself saw accepted, as opposed to what it read back from
// storage. Kept so a screen that mounts after the first acceptance (back from the
// Operation list, say) still knows a send went out since launch, and does not fall back
// to « En attente d'envoi ». Module state on purpose: it dies with the process, which is
// exactly the "since launch" boundary.
let acceptedThisLaunch: LastReport | null = null

export async function persistLastReportedAt(at: Date): Promise<void> {
	const operationId = await loadActiveOperationId()
	if (!operationId) return
	acceptedThisLaunch = { at, operationId }
	await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ at: at.toISOString(), operationId }))
}

function parseLastReport(raw: string): LastReport | null {
	let value: unknown
	try {
		value = JSON.parse(raw)
	} catch {
		return null
	}
	if (typeof value !== 'object' || value === null) return null
	const { at, operationId } = value as { at?: unknown; operationId?: unknown }
	if (typeof at !== 'string' || typeof operationId !== 'string') return null
	const date = new Date(at)
	if (Number.isNaN(date.getTime())) return null
	return { at: date, operationId }
}

// The last accepted send for `operationId`, or null when none is known for it (nothing
// stored, stored for another Operation, or a legacy value without one). Without an
// argument, for the Operation this phone tracks (the Operation list's own question).
export async function loadLastReportedAt(operationId?: string): Promise<Date | null> {
	try {
		const forOperation = operationId ?? (await loadActiveOperationId())
		if (!forOperation) return null
		const raw = await AsyncStorage.getItem(STORAGE_KEY)
		if (!raw) return null
		const report = parseLastReport(raw)
		return report?.operationId === forOperation ? report.at : null
	} catch {
		return null
	}
}

// The last send this process saw accepted for `operationId`, or null if none yet.
export function lastReportAcceptedThisLaunch(operationId: string): Date | null {
	return acceptedThisLaunch?.operationId === operationId ? acceptedThisLaunch.at : null
}

// Test-only: forget what this process saw, as a relaunch would.
export function resetLastReportForTests(): void {
	acceptedThisLaunch = null
}
