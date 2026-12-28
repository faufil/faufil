// Whether the phone moves at all, measured by the native NavisMotion
// module (android/.../NavisMotionModule.kt, ios/NavisField/NavisMotion.swift) from the
// accelerometer. The whole calculation runs natively on a monotonic clock, since JS timers
// freeze in the background; this file only starts, stops and listens.
//
// The tuning lives in motion-tuning.json, the one place both systems read it from (sent to
// the native side with `start()`, read by native-tests/motion for the detector tests).
//
// Like compass-heading.ts, the module is read off `NativeModules` and never trusted: absent
// (Jest, an older build) or broken, every call answers `unavailable` and nothing throws. An
// absence of measure is never reported as stillness.
import { NativeEventEmitter, NativeModules } from 'react-native'

import { warnOnce } from '../warn-once'
import tuning from './motion-tuning.json'

export type MotionState =
	| { state: 'still' | 'moving'; secondsSinceMovement: number }
	| { state: 'unavailable' }

// The once-a-minute line for the diagnostic log, which the threshold is tuned from.
export interface MotionReport {
	state: MotionState['state']
	maxVariation: number
	samples: number
	// `wakeup` or `wakelock` on Android, `coremotion` on iPhone.
	mode: string
	secondsSinceMovement?: number
}

interface NativeMotion {
	addListener(eventType: string): void
	removeListeners(count: number): void
	start(config: typeof tuning): Promise<string>
	stop(): Promise<void>
	getState(): Promise<unknown>
}

const warn = warnOnce('motion')
const UNAVAILABLE: MotionState = { state: 'unavailable' }

function readNativeModule(): NativeMotion | null {
	return (NativeModules.NavisMotion as NativeMotion | null | undefined) ?? null
}

export function toMotionState(value: unknown): MotionState {
	if (typeof value !== 'object' || value === null) return UNAVAILABLE
	const { state, secondsSinceMovement } = value as Record<string, unknown>
	if ((state === 'still' || state === 'moving') && typeof secondsSinceMovement === 'number') {
		return { state, secondsSinceMovement }
	}
	return UNAVAILABLE
}

function toMotionReport(value: unknown): MotionReport | null {
	if (typeof value !== 'object' || value === null) return null
	const raw = value as Record<string, unknown>
	if (typeof raw.maxVariation !== 'number' || typeof raw.samples !== 'number') return null
	const parsed = toMotionState(raw)
	return {
		state: parsed.state,
		maxVariation: raw.maxVariation,
		samples: raw.samples,
		mode: typeof raw.mode === 'string' ? raw.mode : 'unknown',
		...(parsed.state === 'unavailable'
			? {}
			: { secondsSinceMovement: parsed.secondsSinceMovement }),
	}
}

function listen<T>(
	event: string,
	parse: (value: unknown) => T | null,
	listener: (value: T) => void,
): () => void {
	try {
		const nativeModule = readNativeModule()
		if (!nativeModule) return () => {}
		const subscription = new NativeEventEmitter(nativeModule).addListener(event, (value) => {
			const parsed = parse(value)
			if (parsed !== null) listener(parsed)
		})
		return () => subscription.remove()
	} catch (error) {
		warn(`listen ${event} failed`, error)
		return () => {}
	}
}

export const motion = {
	// Starts measuring; calling it again while it runs does nothing. Resolves with the mode
	// the native side took, `unavailable` when there is no module or no accelerometer.
	async start(): Promise<string> {
		const nativeModule = readNativeModule()
		if (!nativeModule) {
			warn('NavisMotion native module unavailable')
			return 'unavailable'
		}
		try {
			return await nativeModule.start(tuning)
		} catch (error) {
			warn('start failed', error)
			return 'unavailable'
		}
	},

	// Stops reading the sensor; harmless when it was not running.
	async stop(): Promise<void> {
		try {
			await readNativeModule()?.stop()
		} catch (error) {
			warn('stop failed', error)
		}
	},

	async getState(): Promise<MotionState> {
		const nativeModule = readNativeModule()
		if (!nativeModule) return UNAVAILABLE
		try {
			return toMotionState(await nativeModule.getState())
		} catch (error) {
			warn('getState failed', error)
			return UNAVAILABLE
		}
	},

	// Every change: `still` after a minute without movement, `moving` at the first one.
	onStateChange(listener: (state: MotionState) => void): () => void {
		return listen('NavisMotionState', toMotionState, listener)
	},

	onReport(listener: (report: MotionReport) => void): () => void {
		return listen('NavisMotionReport', toMotionReport, listener)
	},
}
