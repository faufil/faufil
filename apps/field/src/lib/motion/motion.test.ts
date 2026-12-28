import { DeviceEventEmitter, NativeModules } from 'react-native'

import { type MotionReport, type MotionState, motion, toMotionState } from './index'
import tuning from './motion-tuning.json'

// The real module, with NativeModules.NavisMotion absent (as under Jest and in an
// older build) or replaced by a fake.
const nativeModules = NativeModules as Record<string, unknown>

function fakeModule(overrides: Record<string, unknown> = {}) {
	const fake = {
		start: jest.fn(async () => 'wakeup'),
		stop: jest.fn(async () => undefined),
		getState: jest.fn(async () => ({ state: 'still', secondsSinceMovement: 75 })),
		addListener: jest.fn(),
		removeListeners: jest.fn(),
		...overrides,
	}
	nativeModules.NavisMotion = fake
	return fake
}

let warn: jest.SpyInstance
beforeEach(() => {
	warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
	nativeModules.NavisMotion = undefined
	warn.mockRestore()
})

describe('motion, module absent', () => {
	it('answers unavailable everywhere and never throws', async () => {
		await expect(motion.start()).resolves.toBe('unavailable')
		await expect(motion.stop()).resolves.toBeUndefined()
		await expect(motion.getState()).resolves.toEqual({ state: 'unavailable' })
		const off = motion.onStateChange(jest.fn())
		expect(() => off()).not.toThrow()
	})
})

describe('motion, module present', () => {
	it('sends the shared tuning to the native side', async () => {
		const fake = fakeModule()
		await expect(motion.start()).resolves.toBe('wakeup')
		expect(fake.start).toHaveBeenCalledWith(tuning)
	})

	it('reads a still or moving state with its age', async () => {
		fakeModule()
		await expect(motion.getState()).resolves.toEqual({ state: 'still', secondsSinceMovement: 75 })
	})

	it('turns a failed or malformed answer into unavailable, never into stillness', async () => {
		fakeModule({ getState: jest.fn(async () => ({ state: 'still' })) })
		await expect(motion.getState()).resolves.toEqual({ state: 'unavailable' })
		fakeModule({ getState: jest.fn(async () => Promise.reject(new Error('gone'))) })
		await expect(motion.getState()).resolves.toEqual({ state: 'unavailable' })
		fakeModule({ start: jest.fn(async () => Promise.reject(new Error('no sensor'))) })
		await expect(motion.start()).resolves.toBe('unavailable')
	})

	it('passes state changes and reports on to listeners', () => {
		fakeModule()
		const states: MotionState[] = []
		const reports: MotionReport[] = []
		const offState = motion.onStateChange((state) => states.push(state))
		const offReport = motion.onReport((report) => reports.push(report))

		DeviceEventEmitter.emit('NavisMotionState', { state: 'moving', secondsSinceMovement: 0 })
		DeviceEventEmitter.emit('NavisMotionState', { state: 'unavailable' })
		DeviceEventEmitter.emit('NavisMotionReport', {
			state: 'still',
			maxVariation: 0.04,
			samples: 600,
			mode: 'wakeup',
			secondsSinceMovement: 90,
		})
		offState()
		offReport()
		DeviceEventEmitter.emit('NavisMotionState', { state: 'moving', secondsSinceMovement: 0 })

		expect(states).toEqual([{ state: 'moving', secondsSinceMovement: 0 }, { state: 'unavailable' }])
		expect(reports).toEqual([
			{
				state: 'still',
				maxVariation: 0.04,
				samples: 600,
				mode: 'wakeup',
				secondsSinceMovement: 90,
			},
		])
	})
})

describe('toMotionState', () => {
	it.each([null, 'still', { state: 'asleep', secondsSinceMovement: 1 }, { state: 'moving' }])(
		'reads %p as unavailable',
		(value) => {
			expect(toMotionState(value)).toEqual({ state: 'unavailable' })
		},
	)
})
