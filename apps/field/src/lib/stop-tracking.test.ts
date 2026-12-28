const mockStop = jest.fn()
const mockPersistActiveOperationId = jest.fn().mockResolvedValue(undefined)
const mockPersistActiveOperationName = jest.fn().mockResolvedValue(undefined)
const mockPersistActiveAssignment = jest.fn().mockResolvedValue(undefined)
const mockLogDiagnosticEvent = jest.fn()
const mockCancelMissionNotification = jest.fn().mockResolvedValue(undefined)
const mockPersistMissionContext = jest.fn().mockResolvedValue(undefined)

// The real barrel pulls in react-native-background-geolocation, which has no
// native module under Jest — same reason usePositionTracking.test.tsx mocks it.
jest.mock('./location', () => ({
	locationProvider: {
		stop: (...args: unknown[]) => mockStop(...args),
	},
}))

jest.mock('./active-operation', () => ({
	persistActiveOperationId: (...args: unknown[]) => mockPersistActiveOperationId(...args),
	persistActiveOperationName: (...args: unknown[]) => mockPersistActiveOperationName(...args),
}))

// The persisted Assignment is cleared in the same breath, see this file's own
// header comment.
jest.mock('./active-assignment', () => ({
	persistActiveAssignment: (...args: unknown[]) => mockPersistActiveAssignment(...args),
}))

jest.mock('./diagnostic-log', () => ({
	logDiagnosticEvent: (...args: unknown[]) => mockLogDiagnosticEvent(...args),
}))

// The mission notification is torn down from here, the
// one real ending of tracking, rather than from an effect a departing screen may
// never run again (see this file's own header comment on the leave-operation entry).
jest.mock('./notifications', () => ({
	cancelMissionNotification: (...args: unknown[]) => mockCancelMissionNotification(...args),
}))

jest.mock('./mission-context', () => ({
	persistMissionContext: (...args: unknown[]) => mockPersistMissionContext(...args),
}))

import { stopPositionTracking } from './stop-tracking'

beforeEach(() => {
	jest.clearAllMocks()
	mockPersistActiveOperationId.mockResolvedValue(undefined)
	mockPersistActiveOperationName.mockResolvedValue(undefined)
	mockPersistActiveAssignment.mockResolvedValue(undefined)
	mockCancelMissionNotification.mockResolvedValue(undefined)
	mockPersistMissionContext.mockResolvedValue(undefined)
})

describe('stopPositionTracking', () => {
	it('stops the native provider and clears the Operation the headless task reports to', async () => {
		await stopPositionTracking('sign-out')

		expect(mockStop).toHaveBeenCalledTimes(1)
		expect(mockPersistActiveOperationId).toHaveBeenCalledWith(null)
		// The name is cleared in the same breath as the id, so a stale name
		// never survives what it described (OperationPickerScreen's offline resume).
		expect(mockPersistActiveOperationName).toHaveBeenCalledWith(null)
		// And so does the persisted Assignment: a real stop is exactly the
		// established fact that record is allowed to be cleared on.
		expect(mockPersistActiveAssignment).toHaveBeenCalledWith(null)
	})

	// An exported diagnostic log showing a bare "location tracking stopped" is
	// exactly what made an earlier field report unreadable: the reason is the point of the line.
	it('names the reason in the diagnostic log', async () => {
		await stopPositionTracking('leave-operation')

		expect(mockLogDiagnosticEvent).toHaveBeenCalledWith(
			'info',
			'location tracking stopped (leave-operation)',
		)
	})

	it('carries each reason through distinctly', async () => {
		await stopPositionTracking('assignment-lost')

		expect(mockLogDiagnosticEvent).toHaveBeenCalledWith(
			'info',
			'location tracking stopped (assignment-lost)',
		)
	})

	// Logout and leaving an Operation both await this — a failed AsyncStorage write
	// must not throw back into them and strand the user mid-departure.
	it('resolves (does not throw) when clearing the persisted Operation fails', async () => {
		const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {})
		mockPersistActiveOperationId.mockRejectedValue(new Error('storage unavailable'))

		await expect(stopPositionTracking('sign-out')).resolves.toBeUndefined()
		// The native stop still happened — that is the part that must not be skipped.
		expect(mockStop).toHaveBeenCalledTimes(1)
		warnSpy.mockRestore()
	})

	// The persistent notification must be visible if and
	// only if the device is acquiring positions: every real ending of tracking tears
	// it down, beyond the one (`assignment-lost`) that happened to leave MainTabs
	// mounted with the right prop for `useMissionNotification`'s own effect to fire.
	it.each([['sign-out'], ['leave-operation'], ['assignment-lost'], ['local-wipe']] as const)(
		'cancels the mission notification and clears its persisted context (%s)',
		async (reason) => {
			await stopPositionTracking(reason)

			expect(mockCancelMissionNotification).toHaveBeenCalledTimes(1)
			expect(mockPersistMissionContext).toHaveBeenCalledWith(null)
		},
	)

	it('does not throw when cancelling the mission notification fails', async () => {
		const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {})
		mockCancelMissionNotification.mockRejectedValue(new Error('notifee unavailable'))

		await expect(stopPositionTracking('leave-operation')).resolves.toBeUndefined()
		expect(mockStop).toHaveBeenCalledTimes(1)
		warnSpy.mockRestore()
	})
})
