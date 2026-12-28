import { NativeModules } from 'react-native'

import CompassHeading from './compass-heading'

// This file imports the real `./compass-heading` module (nothing
// mocks it away, unlike useCompassHeading.test.tsx) precisely because the bug
// it guards against is a crash at *import time*: under Jest, exactly like a
// stale Gradle autolinking cache in production, `NativeModules.CompassHeading`
// is never registered. Successfully importing this module and calling its
// exports without throwing is itself the regression test — the old
// `import RawCompassHeading from 'react-native-compass-heading'` would have
// thrown right here (its own index.js accesses a throwing Proxy at require
// time), before any `it()` block even ran.
const nativeModules = NativeModules as Record<string, unknown>

describe('CompassHeading', () => {
	afterEach(() => {
		nativeModules.CompassHeading = undefined
	})

	it('start()/stop() never throw when the native module is absent, and warn only once', () => {
		const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
		const callback = jest.fn()

		expect(() => CompassHeading.start(3, callback)).not.toThrow()
		expect(() => CompassHeading.stop()).not.toThrow()
		expect(() => CompassHeading.start(3, callback)).not.toThrow()

		expect(callback).not.toHaveBeenCalled()
		expect(warn).toHaveBeenCalledTimes(1)
		expect(warn).toHaveBeenCalledWith(expect.stringContaining('[compass-heading]'))

		warn.mockRestore()
	})

	it('subscribes to native heading updates once a module is registered', () => {
		const start = jest.fn()
		const stop = jest.fn()
		const addListener = jest.fn()
		const removeListeners = jest.fn()
		nativeModules.CompassHeading = { start, stop, addListener, removeListeners }

		const callback = jest.fn()
		CompassHeading.start(3, callback)

		expect(start).toHaveBeenCalledWith(3)

		CompassHeading.stop()
		expect(stop).toHaveBeenCalledTimes(1)
	})
})
