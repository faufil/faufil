// react-native-compass-heading ships no types of its own (`declare const
// CompassHeading: any`) — this is the one place that reads the raw native
// module and casts it, so nothing else in the app touches an untyped import
// directly. On iOS it's backed by CLLocationManager's own heading updates
// (covered by the location permission this app already requests), not
// CoreMotion — no separate Info.plist entry needed; Android sensor access
// needs no manifest permission at all.
//
// Never `import` the package itself: its own index.js accesses
// `CompassHeading.start` at require time to wrap it, and when the native
// module is missing that access lands on a `Proxy` whose every `get` trap
// throws — a stale Gradle autolinking cache survives `gradlew clean` (the
// same class of bug already hit and fixed for RNDeviceInfo, see
// device-info.ts) — crashing the whole bundle at startup with a blank white
// screen, before this file's own code ever runs. `NativeModules.CompassHeading`
// is a plain property lookup that never throws; this file reimplements the
// package's thin start/stop wrapper on top of it so an absent module degrades
// the compass to "never updates" instead of crashing.
import type { EmitterSubscription } from 'react-native'
import { NativeEventEmitter, NativeModules } from 'react-native'

import { warnOnce } from './warn-once'

export interface CompassHeadingReading {
	heading: number
	accuracy: number
}

interface CompassHeadingModule {
	start(degreeUpdateRate: number, callback: (reading: CompassHeadingReading) => void): void
	stop(): void
}

interface CompassHeadingNativeModule {
	addListener(eventType: string): void
	removeListeners(count: number): void
	start(degreeUpdateRate: number): unknown
	stop(): unknown
}

const warn = warnOnce('compass-heading')

function readNativeModule(): CompassHeadingNativeModule | null {
	return (NativeModules.CompassHeading as CompassHeadingNativeModule | null | undefined) ?? null
}

let subscription: EmitterSubscription | null = null

const CompassHeading: CompassHeadingModule = {
	start(degreeUpdateRate, callback) {
		try {
			const nativeModule = readNativeModule()
			if (!nativeModule) {
				warn('CompassHeading native module unavailable')
				return
			}
			subscription?.remove()
			const emitter = new NativeEventEmitter(nativeModule)
			subscription = emitter.addListener('HeadingUpdated', (reading: CompassHeadingReading) => {
				callback(reading)
			})
			void nativeModule.start(degreeUpdateRate)
		} catch (error) {
			warn('start failed', error)
		}
	},
	stop() {
		try {
			subscription?.remove()
			subscription = null
			void readNativeModule()?.stop()
		} catch (error) {
			warn('stop failed', error)
		}
	},
}
export default CompassHeading
