import { clearMockAsyncStorage } from '../async-storage-fake.test-helpers'

import AsyncStorage from '@react-native-async-storage/async-storage'
import { NativeModules } from 'react-native'

import { persistMissionContext } from '../mission-context'
import { PHONE_MEASURES_CONFIG_KEY } from './config'
import {
	endPhoneMeasures,
	runPhoneMeasures,
	runPhoneMeasuresInBackground,
	setPhoneMeasuresSoloOuting,
	stopPhoneMeasures,
} from './index'
import { NATIVE_CALL_TIMEOUT_MS } from './native'
import { resetPhoneMeasuresFlushForTests } from './upload'

// When the native module runs, against a fake NativeModules.NavisPhoneMeasures.
const nativeModules = NativeModules as Record<string, unknown>
const OPERATION = '0b6f3f43-3c7a-4d5e-9c43-1df1a8f3c1aa'

function fakeModule(overrides: Record<string, unknown> = {}) {
	const fake = {
		start: jest.fn(async () => true),
		stop: jest.fn(async () => undefined),
		setSoloOuting: jest.fn(async () => undefined),
		read: jest.fn(async () => [] as unknown[]),
		confirm: jest.fn(async () => undefined),
		clear: jest.fn(async () => undefined),
		...overrides,
	}
	nativeModules.NavisPhoneMeasures = fake
	return fake
}

function client(measure: boolean | Error) {
	return {
		fetchConfig: jest.fn(async () => {
			if (measure instanceof Error) throw measure
			return { measure }
		}),
		send: jest.fn(async () => ({ lastSeq: null })),
	}
}

let warn: jest.SpyInstance
beforeEach(() => {
	resetPhoneMeasuresFlushForTests()
	clearMockAsyncStorage()
	warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
	nativeModules.NavisPhoneMeasures = undefined
	warn.mockRestore()
})

describe('runPhoneMeasures', () => {
	it('starts the measure and sends what waits when the server asks for it', async () => {
		const native = fakeModule({
			read: jest.fn(async () => [{ seq: 0, json: '{"seq":0,"capturedAt":0}' }]),
		})
		const api = client(true)
		await runPhoneMeasures(api, OPERATION, true)
		expect(native.start).toHaveBeenCalledWith(
			expect.objectContaining({ operationId: OPERATION, soloOutingActive: true }),
		)
		expect(api.send).toHaveBeenCalledTimes(1)
		expect(native.confirm).toHaveBeenCalledWith(0)
		expect(await AsyncStorage.getItem(PHONE_MEASURES_CONFIG_KEY)).toBe('true')
	})

	it('never starts when the server says not to measure, and drops what was kept', async () => {
		const native = fakeModule()
		await runPhoneMeasures(client(false), OPERATION, false)
		expect(native.start).not.toHaveBeenCalled()
		expect(native.clear).toHaveBeenCalled()
		expect(native.read).not.toHaveBeenCalled()
	})

	it('follows the last answer when the server cannot be reached', async () => {
		const native = fakeModule()
		await runPhoneMeasures(client(true), OPERATION, false)
		native.start.mockClear()
		await runPhoneMeasures(client(new Error('offline')), OPERATION, false)
		expect(native.start).toHaveBeenCalledTimes(1)
	})

	it('measures nothing offline when the server never answered', async () => {
		const native = fakeModule()
		await runPhoneMeasures(client(new Error('offline')), OPERATION, false)
		expect(native.start).not.toHaveBeenCalled()
	})

	it('does nothing without the native module (iPhone, older build)', async () => {
		const api = client(true)
		await expect(runPhoneMeasures(api, OPERATION, false)).resolves.toBeUndefined()
		expect(api.fetchConfig).not.toHaveBeenCalled()
	})

	it('never throws when the native module fails', async () => {
		fakeModule({ start: jest.fn(async () => Promise.reject(new Error('boom'))) })
		await expect(runPhoneMeasures(client(true), OPERATION, false)).resolves.toBeUndefined()
		await expect(setPhoneMeasuresSoloOuting(true)).resolves.toBeUndefined()
	})
})

describe('a start racing the end of tracking', () => {
	it('does not start when tracking ended while the server was being asked', async () => {
		const native = fakeModule()
		let answer: (value: { measure: boolean }) => void = () => {}
		const api = {
			fetchConfig: jest.fn(
				() =>
					new Promise<{ measure: boolean }>((resolve) => {
						answer = resolve
					}),
			),
			send: jest.fn(),
		}
		const running = runPhoneMeasures(api, OPERATION, false)
		await endPhoneMeasures(true) // sign-out
		answer({ measure: true })
		await running
		expect(native.start).not.toHaveBeenCalled()
	})

	it('does not start when a Pause « Indisponible » came while the server was being asked', async () => {
		const native = fakeModule()
		let answer: (value: { measure: boolean }) => void = () => {}
		const api = {
			fetchConfig: jest.fn(
				() =>
					new Promise<{ measure: boolean }>((resolve) => {
						answer = resolve
					}),
			),
			send: jest.fn(),
		}
		const running = runPhoneMeasures(api, OPERATION, false)
		await stopPhoneMeasures()
		answer({ measure: true })
		await running
		expect(native.start).not.toHaveBeenCalled()
		expect(native.stop).toHaveBeenCalled()
	})

	it('forgets the server answer on sign-out, not on a departure', async () => {
		fakeModule()
		await runPhoneMeasures(client(true), OPERATION, false)
		await endPhoneMeasures(false)
		expect(await AsyncStorage.getItem(PHONE_MEASURES_CONFIG_KEY)).toBe('true')
		await endPhoneMeasures(true)
		expect(await AsyncStorage.getItem(PHONE_MEASURES_CONFIG_KEY)).toBeNull()
	})
})

describe('a native call that never answers', () => {
	it('gives up after a few seconds, so a sign-out is not held up', async () => {
		jest.useFakeTimers()
		try {
			fakeModule({ clear: jest.fn(() => new Promise(() => {})) })
			const ending = endPhoneMeasures(true)
			await jest.advanceTimersByTimeAsync(NATIVE_CALL_TIMEOUT_MS)
			await expect(ending).resolves.toBeUndefined()
		} finally {
			jest.useRealTimers()
		}
	})
})

describe('runPhoneMeasuresInBackground', () => {
	it('stops instead during a Pause « Indisponible » set while the app was closed', async () => {
		const native = fakeModule()
		await AsyncStorage.setItem(PHONE_MEASURES_CONFIG_KEY, 'true')
		await persistMissionContext({
			operationName: 'Op',
			assetStatus: { code: 'unavailable' },
			destination: null,
		} as unknown as Parameters<typeof persistMissionContext>[0])
		await runPhoneMeasuresInBackground(client(true), OPERATION)
		expect(native.start).not.toHaveBeenCalled()
		expect(native.stop).toHaveBeenCalled()
	})

	it('starts again without asking, and without touching the Sortie en solo', async () => {
		const native = fakeModule()
		await AsyncStorage.setItem(PHONE_MEASURES_CONFIG_KEY, 'true')
		const api = client(true)
		await runPhoneMeasuresInBackground(api, OPERATION)
		expect(api.fetchConfig).not.toHaveBeenCalled()
		expect(native.start).toHaveBeenCalledWith(
			expect.not.objectContaining({ soloOutingActive: expect.anything() }),
		)
	})

	it('stays off when the last answer was no', async () => {
		const native = fakeModule()
		await AsyncStorage.setItem(PHONE_MEASURES_CONFIG_KEY, 'false')
		await runPhoneMeasuresInBackground(client(true), OPERATION)
		expect(native.start).not.toHaveBeenCalled()
	})
})

describe('endPhoneMeasures', () => {
	it('stops, and drops the rows only when asked', async () => {
		const native = fakeModule()
		await endPhoneMeasures(false)
		expect(native.stop).toHaveBeenCalled()
		expect(native.clear).not.toHaveBeenCalled()
		await endPhoneMeasures(true)
		expect(native.clear).toHaveBeenCalled()
	})
})
