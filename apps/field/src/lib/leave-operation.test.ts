import { leaveOperation, releaseMoyenOnLeave } from './leave-operation'

const STATUSES = [
	{ id: 'st-available', code: 'available' as const },
	{ id: 'st-active', code: 'active' as const },
	{ id: 'st-unavailable', code: 'unavailable' as const },
	// A from-scratch custom status carries no code — must be skipped by the find.
	{ id: 'st-custom', code: null },
]

describe('releaseMoyenOnLeave', () => {
	it('does nothing when the user has no active assignment', async () => {
		const loadStatuses = jest.fn(() => Promise.resolve(STATUSES))
		const setUnavailable = jest.fn(() => Promise.resolve())

		await releaseMoyenOnLeave({ hasActiveAssignment: false, loadStatuses, setUnavailable })

		expect(loadStatuses).not.toHaveBeenCalled()
		expect(setUnavailable).not.toHaveBeenCalled()
	})

	it('flips the Moyen to the unavailable status id when an assignment is active', async () => {
		const loadStatuses = jest.fn(() => Promise.resolve(STATUSES))
		const setUnavailable = jest.fn(() => Promise.resolve())

		await releaseMoyenOnLeave({ hasActiveAssignment: true, loadStatuses, setUnavailable })

		expect(setUnavailable).toHaveBeenCalledTimes(1)
		expect(setUnavailable).toHaveBeenCalledWith('st-unavailable')
	})

	it('is a no-op when the operation has no unavailable status defined', async () => {
		const withoutUnavailable = STATUSES.filter((status) => status.code !== 'unavailable')
		const loadStatuses = jest.fn(() => Promise.resolve(withoutUnavailable))
		const setUnavailable = jest.fn(() => Promise.resolve())

		await releaseMoyenOnLeave({ hasActiveAssignment: true, loadStatuses, setUnavailable })

		expect(setUnavailable).not.toHaveBeenCalled()
	})

	it('swallows a failed status call so the local departure is never blocked (best-effort)', async () => {
		const loadStatuses = jest.fn(() => Promise.resolve(STATUSES))
		const setUnavailable = jest.fn(() => Promise.reject(new Error('offline')))

		await expect(
			releaseMoyenOnLeave({ hasActiveAssignment: true, loadStatuses, setUnavailable }),
		).resolves.toBeUndefined()
		expect(setUnavailable).toHaveBeenCalledTimes(1)
	})

	it('swallows a failed status-list load too, without ever calling setUnavailable', async () => {
		const loadStatuses = jest.fn(() => Promise.reject(new Error('offline')))
		const setUnavailable = jest.fn(() => Promise.resolve())

		await expect(
			releaseMoyenOnLeave({ hasActiveAssignment: true, loadStatuses, setUnavailable }),
		).resolves.toBeUndefined()
		expect(setUnavailable).not.toHaveBeenCalled()
	})
})

// "what protects the phone carrier never sits behind what
// informs the PC". `handleLeaveOperation` used to await `releaseMoyenOnLeave` (whose
// `setUnavailable` is a react-query `mutateAsync`) before stopping tracking; offline,
// with `onlineManager` wired, that mutation goes `isPaused` and its promise never
// settles, so tracking was never stopped and the user was stranded on the operation
// picker's `finally` alone. This is the fix, isolated from React/navigation/tRPC so
// the ordering guarantee is provable without a device.
describe('leaveOperation', () => {
	it('stops tracking, then navigates, before the Moyen release settles', async () => {
		const calls: string[] = []
		const stopTracking = jest.fn(async () => {
			calls.push('stop')
		})
		const navigateToPicker = jest.fn(() => {
			calls.push('navigate')
		})
		const releaseMoyen = jest.fn(async () => {
			calls.push('release')
		})

		await leaveOperation({ stopTracking, navigateToPicker, releaseMoyen })

		expect(calls).toEqual(['stop', 'navigate', 'release'])
	})

	// The exact trap this ticket reports: a release that never settles (the
	// `onlineManager`-paused `mutateAsync`) must change nothing about the stop.
	it('navigates without waiting for a Moyen release that never settles', async () => {
		const stopTracking = jest.fn(async () => {})
		const navigateToPicker = jest.fn()
		const releaseMoyen = jest.fn(() => new Promise<void>(() => {})) // never resolves

		await leaveOperation({ stopTracking, navigateToPicker, releaseMoyen })

		expect(navigateToPicker).toHaveBeenCalledTimes(1)
		expect(releaseMoyen).toHaveBeenCalledTimes(1)
	})

	// Mirrors the existing `stopPositionTracking` resilience: a departure must not be
	// able to strand the user on the current screen.
	it('still navigates when stopping tracking throws', async () => {
		const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {})
		const stopTracking = jest.fn(async () => {
			throw new Error('native stop failed')
		})
		const navigateToPicker = jest.fn()
		const releaseMoyen = jest.fn(async () => {})

		await leaveOperation({ stopTracking, navigateToPicker, releaseMoyen })

		expect(navigateToPicker).toHaveBeenCalledTimes(1)
		warnSpy.mockRestore()
	})

	it('still fires the Moyen release when stopping tracking throws', async () => {
		const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {})
		const stopTracking = jest.fn(async () => {
			throw new Error('native stop failed')
		})
		const navigateToPicker = jest.fn()
		const releaseMoyen = jest.fn(async () => {})

		await leaveOperation({ stopTracking, navigateToPicker, releaseMoyen })

		expect(releaseMoyen).toHaveBeenCalledTimes(1)
		warnSpy.mockRestore()
	})

	// A rejection from a fire-and-forget release must never surface as an unhandled
	// rejection back at the caller — `releaseMoyenOnLeave` already swallows its own
	// failures, but this orchestrator must not assume that of every caller.
	it('does not reject when the Moyen release rejects', async () => {
		const stopTracking = jest.fn(async () => {})
		const navigateToPicker = jest.fn()
		const releaseMoyen = jest.fn(() => Promise.reject(new Error('offline')))

		await expect(
			leaveOperation({ stopTracking, navigateToPicker, releaseMoyen }),
		).resolves.toBeUndefined()
	})
})
