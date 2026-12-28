import { type SignOutDeps, signOutWithDeregister } from './sign-out'

function makeDeps(overrides: Partial<Record<keyof SignOutDeps, jest.Mock>> = {}) {
	return {
		deregister: jest.fn().mockResolvedValue(undefined),
		loadAddress: jest.fn().mockResolvedValue('endpoint-123'),
		clearAddress: jest.fn().mockResolvedValue(undefined),
		signOut: jest.fn().mockResolvedValue(undefined),
		onError: jest.fn(),
		...overrides,
	}
}

describe('signOutWithDeregister', () => {
	it('deregisters this device by its persisted address, then signs out', async () => {
		const deps = makeDeps()
		await signOutWithDeregister(deps)

		expect(deps.deregister).toHaveBeenCalledWith('endpoint-123')
		expect(deps.clearAddress).toHaveBeenCalled()
		expect(deps.signOut).toHaveBeenCalled()
		// Deregister runs while still authenticated — before the session is destroyed.
		expect(deps.deregister.mock.invocationCallOrder[0]).toBeLessThan(
			deps.signOut.mock.invocationCallOrder[0],
		)
	})

	it('still signs out when deregister fails (offline) — the failure is tolerated', async () => {
		const deps = makeDeps({ deregister: jest.fn().mockRejectedValue(new Error('network down')) })

		await expect(signOutWithDeregister(deps)).resolves.toBeUndefined()

		expect(deps.signOut).toHaveBeenCalled() // logout completed anyway
		expect(deps.clearAddress).not.toHaveBeenCalled() // left in place; the row dies on its own
		expect(deps.onError).toHaveBeenCalled()
	})

	it('skips the deregister call and just signs out when no address is registered', async () => {
		const deps = makeDeps({ loadAddress: jest.fn().mockResolvedValue(null) })

		await signOutWithDeregister(deps)

		expect(deps.deregister).not.toHaveBeenCalled()
		expect(deps.signOut).toHaveBeenCalled()
	})

	it('tolerates an unreadable address store and still signs out', async () => {
		const deps = makeDeps({ loadAddress: jest.fn().mockRejectedValue(new Error('storage error')) })

		await expect(signOutWithDeregister(deps)).resolves.toBeUndefined()

		expect(deps.deregister).not.toHaveBeenCalled()
		expect(deps.signOut).toHaveBeenCalled()
	})
})
