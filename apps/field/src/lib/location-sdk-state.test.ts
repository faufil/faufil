import { canForceMoving, describeSdkState, sdkStateMessageKey } from './location-sdk-state'

// When no position arrives, three different bugs looked identical: the SDK
// stopped, the SDK running but believing itself stationary, and the SDK emitting while
// the send fails. This is the layer that tells the first two apart.
describe('describeSdkState', () => {
	it('reports moving when the SDK is running and believes it is moving', () => {
		expect(describeSdkState({ enabled: true, isMoving: true }, { supported: true })).toEqual({
			kind: 'moving',
		})
	})

	it('reports stationary when the SDK is running but believes it is still', () => {
		// The emulator's permanent state, and the whole reason this screen exists.
		expect(describeSdkState({ enabled: true, isMoving: false }, { supported: true })).toEqual({
			kind: 'stationary',
		})
	})

	// A stale `isMoving` on a stopped SDK would otherwise read as "moving" — precisely
	// the false reassurance the ticket is removing.
	it('reports stopped even when the motion flag is still set', () => {
		expect(describeSdkState({ enabled: false, isMoving: true }, { supported: true })).toEqual({
			kind: 'stopped',
		})
	})

	it('says unsupported rather than inventing a state for a provider without diagnostics', () => {
		expect(describeSdkState({ enabled: true, isMoving: true }, { supported: false })).toEqual({
			kind: 'unsupported',
		})
		// Unsupported outranks everything: there is no state to report at all.
		expect(describeSdkState(null, { supported: false })).toEqual({ kind: 'unsupported' })
	})

	it('says unknown before the first read, rather than showing a blank', () => {
		expect(describeSdkState(null, { supported: true })).toEqual({ kind: 'unknown' })
		expect(describeSdkState(undefined, { supported: true })).toEqual({ kind: 'unknown' })
	})
})

describe('sdkStateMessageKey', () => {
	it('gives every case its own message', () => {
		const keys = (
			[
				{ kind: 'unsupported' },
				{ kind: 'unknown' },
				{ kind: 'stopped' },
				{ kind: 'stationary' },
				{ kind: 'moving' },
			] as const
		).map((label) => sdkStateMessageKey(label))

		expect(new Set(keys).size).toBe(keys.length)
		expect(keys).toContain('field.profile.sdkStateStationary')
		expect(keys).toContain('field.profile.sdkStateStopped')
	})
})

describe('canForceMoving', () => {
	it('is offered only where the SDK can actually be forced', () => {
		expect(canForceMoving({ supported: true })).toBe(true)
		expect(canForceMoving({ supported: false })).toBe(false)
	})
})
