import { type WipeLocalDataDeps, wipeLocalData } from './wipe-local-data'

function makeDeps(overrides: Partial<WipeLocalDataDeps> = {}): WipeLocalDataDeps {
	return {
		stopTracking: jest.fn().mockResolvedValue(undefined),
		destroySdkResidue: jest.fn().mockResolvedValue(undefined),
		resetOfflineMapPacks: jest.fn().mockResolvedValue(undefined),
		clearKeychainSession: jest.fn().mockResolvedValue(undefined),
		clearStorageKeys: jest.fn().mockResolvedValue(undefined),
		resetOutbox: jest.fn().mockResolvedValue(undefined),
		...overrides,
	}
}

describe('wipeLocalData', () => {
	it('runs every residual store through its own step', async () => {
		const deps = makeDeps()

		await wipeLocalData(deps)

		expect(deps.stopTracking).toHaveBeenCalled()
		expect(deps.destroySdkResidue).toHaveBeenCalled()
		expect(deps.resetOfflineMapPacks).toHaveBeenCalled()
		expect(deps.clearKeychainSession).toHaveBeenCalled()
		expect(deps.clearStorageKeys).toHaveBeenCalled()
		expect(deps.resetOutbox).toHaveBeenCalled()
	})

	// The module-level outbox cache must not be reset while a stale
	// `loadPersistedPoiOutbox()` could still race in and read the AsyncStorage key back
	// before `clearStorageKeys` has actually emptied it.
	it('resets the outbox module state after the persisted keys are cleared', async () => {
		const deps = makeDeps()

		await wipeLocalData(deps)

		const clearOrder = (deps.clearStorageKeys as jest.Mock).mock.invocationCallOrder[0]
		const resetOrder = (deps.resetOutbox as jest.Mock).mock.invocationCallOrder[0]
		expect(clearOrder).toBeLessThan(resetOrder)
	})

	it('stops tracking before destroying the SDK location table — destroying while the SDK still captures would repopulate it', async () => {
		const deps = makeDeps()

		await wipeLocalData(deps)

		const stopOrder = (deps.stopTracking as jest.Mock).mock.invocationCallOrder[0]
		const destroyOrder = (deps.destroySdkResidue as jest.Mock).mock.invocationCallOrder[0]
		expect(stopOrder).toBeLessThan(destroyOrder)
	})

	it('runs every step even when an earlier one fails — one failing residual store must not leave the rest untouched', async () => {
		const deps = makeDeps({
			destroySdkResidue: jest.fn().mockRejectedValue(new Error('native error')),
		})

		await wipeLocalData(deps)

		expect(deps.resetOfflineMapPacks).toHaveBeenCalled()
		expect(deps.clearKeychainSession).toHaveBeenCalled()
		expect(deps.clearStorageKeys).toHaveBeenCalled()
	})

	it('reports which step failed rather than swallowing the error silently', async () => {
		const error = new Error('native error')
		const deps = makeDeps({ resetOfflineMapPacks: jest.fn().mockRejectedValue(error) })
		const onError = jest.fn()

		await wipeLocalData({ ...deps, onError })

		expect(onError).toHaveBeenCalledWith('resetOfflineMapPacks', error)
	})
})
