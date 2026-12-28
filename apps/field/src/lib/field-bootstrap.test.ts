import { runFieldBootstrap } from './field-bootstrap'

const mockLoadCachedToken = jest.fn()
const mockLoadStoredSelection = jest.fn()
const mockLoadStoredLanguage = jest.fn()
const mockLoadStoredFieldDebugLogging = jest.fn()
const mockLoadPersistedDiagnosticLog = jest.fn()
const mockLoadPendingJoinLink = jest.fn()
const mockLoadActiveOperationId = jest.fn()
const mockLogDiagnosticEvent = jest.fn()
const mockClearLegacyNavisStorage = jest.fn()

jest.mock('./auth-client', () => ({
	loadCachedToken: (...args: unknown[]) => mockLoadCachedToken(...args),
}))
jest.mock('./server-profile', () => ({
	defaultSelection: () => ({ profileId: 'production', offgridAddress: '', localAddress: '' }),
	loadStoredSelection: (...args: unknown[]) => mockLoadStoredSelection(...args),
}))
jest.mock('./language', () => ({
	DEFAULT_LANGUAGE: 'fr',
	loadStoredLanguage: (...args: unknown[]) => mockLoadStoredLanguage(...args),
}))
jest.mock('./field-debug', () => ({
	FIELD_DEBUG_LOGGING_DEFAULT: true,
	loadStoredFieldDebugLogging: (...args: unknown[]) => mockLoadStoredFieldDebugLogging(...args),
}))
jest.mock('./diagnostic-log', () => ({
	loadPersistedDiagnosticLog: (...args: unknown[]) => mockLoadPersistedDiagnosticLog(...args),
	logDiagnosticEvent: (...args: unknown[]) => mockLogDiagnosticEvent(...args),
}))
jest.mock('./pending-join-link', () => ({
	loadPendingJoinLink: (...args: unknown[]) => mockLoadPendingJoinLink(...args),
}))
jest.mock('./active-operation', () => ({
	loadActiveOperationId: (...args: unknown[]) => mockLoadActiveOperationId(...args),
}))
jest.mock('./legacy-navis-storage', () => ({
	clearLegacyNavisStorage: (...args: unknown[]) => mockClearLegacyNavisStorage(...args),
}))

beforeEach(() => {
	jest.clearAllMocks()
	mockLoadCachedToken.mockResolvedValue(undefined)
	mockLoadStoredSelection.mockResolvedValue({
		profileId: 'production',
		offgridAddress: '',
		localAddress: '',
	})
	mockLoadStoredLanguage.mockResolvedValue('fr')
	mockLoadStoredFieldDebugLogging.mockResolvedValue(true)
	mockLoadPersistedDiagnosticLog.mockResolvedValue(undefined)
	mockLoadPendingJoinLink.mockResolvedValue(null)
	mockLoadActiveOperationId.mockResolvedValue('operation-1')
	mockClearLegacyNavisStorage.mockResolvedValue(undefined)
})

describe('runFieldBootstrap', () => {
	it('resolves with every loaded value when all reads succeed', async () => {
		const result = await runFieldBootstrap(50)

		expect(result).toEqual({
			fieldDebugLogging: true,
			selection: { profileId: 'production', offgridAddress: '', localAddress: '' },
			language: 'fr',
			themePreference: 'system',
			pendingJoinLink: null,
			activeOperationId: 'operation-1',
		})
		expect(mockLogDiagnosticEvent).not.toHaveBeenCalled()
	})

	// The bug this ticket describes: one rejecting read left `setTokenLoaded(true)`
	// (App.tsx) never called, stranding the app on the splash screen.
	it('falls back to the default and logs, without blocking the other reads, when a read rejects', async () => {
		mockLoadActiveOperationId.mockRejectedValue(new Error('AsyncStorage unavailable'))

		const result = await runFieldBootstrap(50)

		expect(result.activeOperationId).toBeNull()
		expect(result.fieldDebugLogging).toBe(true)
		expect(mockLogDiagnosticEvent).toHaveBeenCalledWith(
			'error',
			expect.stringContaining('bootstrap: active operation id failed (AsyncStorage unavailable)'),
		)
	})

	// The other bug this ticket describes: a read that never settles at all
	// (a locked Keychain, a degraded emulator) — nothing short of a bounded
	// timeout can recover from this one.
	it('falls back to the default and logs, without hanging, when a read never settles', async () => {
		mockLoadPendingJoinLink.mockReturnValue(new Promise(() => {}))

		const result = await runFieldBootstrap(10)

		expect(result.pendingJoinLink).toBeNull()
		expect(result.activeOperationId).toBe('operation-1')
		expect(mockLogDiagnosticEvent).toHaveBeenCalledWith(
			'error',
			expect.stringContaining('bootstrap: pending join link failed (timed out after 10 ms)'),
		)
	})

	it('erases what the Navis-named app left behind', async () => {
		await runFieldBootstrap(50)

		expect(mockClearLegacyNavisStorage).toHaveBeenCalledTimes(1)
	})

	it('still starts when that cleanup fails, and logs it', async () => {
		mockClearLegacyNavisStorage.mockRejectedValue(new Error('Keychain locked'))

		const result = await runFieldBootstrap(50)

		expect(result.activeOperationId).toBe('operation-1')
		expect(mockLogDiagnosticEvent).toHaveBeenCalledWith(
			'error',
			expect.stringContaining('bootstrap: legacy storage cleanup failed (Keychain locked)'),
		)
	})
})
