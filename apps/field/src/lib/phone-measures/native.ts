// The native NavisPhoneMeasures module, same methods on Android
// (NavisPhoneMeasuresModule.kt) and iPhone (NavisPhoneMeasures.swift). It writes the rows
// itself, JS frozen or not; this file starts, stops, reads and confirms.
//
// Like motion/index.ts, the module is read off `NativeModules` and never trusted: absent
// (Jest, an older build) or broken, every call does nothing and nothing throws. A
// failure here must never reach the position tracking.
import { NativeModules } from 'react-native'

import { warnOnce } from '../warn-once'

export interface PhoneMeasuresStart {
	operationId: string
	appVersion?: string
	// Left out by the headless task, which does not know: the native side keeps its value.
	soloOutingActive?: boolean
}

// One row kept on the phone: its number, and the JSON text the native side wrote.
export interface StoredRow {
	seq: number
	json: string
}

interface NativePhoneMeasures {
	start(config: PhoneMeasuresStart): Promise<boolean>
	stop(): Promise<void>
	setSoloOuting(active: boolean): Promise<void>
	read(limit: number): Promise<StoredRow[]>
	confirm(seq: number): Promise<void>
	clear(): Promise<void>
}

const warn = warnOnce('phone-measures')

function readNativeModule(): NativePhoneMeasures | null {
	return (NativeModules.NavisPhoneMeasures as NativePhoneMeasures | null | undefined) ?? null
}

// A native call that never answers (worker gone, busy rewriting a full queue) must not hold
// up its caller: a sign-out waits on `clear()`.
export const NATIVE_CALL_TIMEOUT_MS = 3_000

async function call<T>(name: string, fallback: T, run: (m: NativePhoneMeasures) => Promise<T>) {
	const nativeModule = readNativeModule()
	if (!nativeModule) return fallback
	let timer: ReturnType<typeof setTimeout> | undefined
	const timeout = new Promise<T>((resolve) => {
		timer = setTimeout(() => {
			warn(`${name} timed out`)
			resolve(fallback)
		}, NATIVE_CALL_TIMEOUT_MS)
	})
	try {
		return await Promise.race([run(nativeModule), timeout])
	} catch (error) {
		warn(`${name} failed`, error)
		return fallback
	} finally {
		clearTimeout(timer)
	}
}

export const nativePhoneMeasures = {
	isAvailable: (): boolean => readNativeModule() !== null,
	// Starts measuring, or only changes the Operation when it already runs.
	start: (config: PhoneMeasuresStart) => call('start', false, (m) => m.start(config)),
	stop: () => call('stop', undefined, (m) => m.stop()),
	setSoloOuting: (active: boolean) =>
		call('setSoloOuting', undefined, (m) => m.setSoloOuting(active)),
	// The oldest rows first.
	read: (limit: number) => call('read', [] as StoredRow[], (m) => m.read(limit)),
	confirm: (seq: number) => call('confirm', undefined, (m) => m.confirm(seq)),
	// Stops, and drops every row: sign-out, local wipe, or the server says not to measure.
	clear: () => call('clear', undefined, (m) => m.clear()),
}

export type NativePhoneMeasuresApi = typeof nativePhoneMeasures
