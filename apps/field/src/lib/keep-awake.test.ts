import { TurboModuleRegistry } from 'react-native'

import KeepAwake from './keep-awake'

// This file imports the real `./keep-awake` module (nothing mocks it
// away, unlike useKeepAwake.test.tsx) precisely because the bug it guards
// against is a crash at *import/require time*: under Jest, exactly like a
// stale Gradle autolinking cache in production, the `ReactNativeKCKeepAwake`
// TurboModule is never registered. Successfully importing this module and
// calling its exports without throwing is itself the regression test — the
// old `import { activateKeepAwake } from '@sayem314/react-native-keep-awake'`
// would have thrown right here, before any `it()` block even ran.
describe('KeepAwake', () => {
	afterEach(() => {
		jest.restoreAllMocks()
	})

	it('activate()/deactivate() never throw when the native module is absent, and warn only once', () => {
		const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})

		expect(() => KeepAwake.activate()).not.toThrow()
		expect(() => KeepAwake.deactivate()).not.toThrow()
		expect(() => KeepAwake.activate()).not.toThrow()

		expect(warn).toHaveBeenCalledTimes(1)
		expect(warn).toHaveBeenCalledWith(expect.stringContaining('[keep-awake]'))
	})

	it('delegates to the native module once one is registered', () => {
		const activate = jest.fn()
		const deactivate = jest.fn()
		jest
			.spyOn(TurboModuleRegistry, 'get')
			.mockReturnValue({ activate, deactivate } as unknown as NonNullable<
				ReturnType<typeof TurboModuleRegistry.get>
			>)

		KeepAwake.activate()
		KeepAwake.deactivate()

		expect(activate).toHaveBeenCalledTimes(1)
		expect(deactivate).toHaveBeenCalledTimes(1)
	})
})
