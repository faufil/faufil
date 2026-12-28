import { beforeEach, describe, expect, it, vi } from 'vitest'

const statusMock = vi.fn()
vi.mock('@/lib/trpc', () => ({
	trpcClient: { setup: { status: { query: () => statusMock() } } },
}))
vi.mock('@/lib/retry-transient', () => ({
	retryTransient: (call: () => unknown) => call(),
}))

const { redirectFromLoginToSetup, redirectFromSetupToLogin } = await import('./setup-guard')

beforeEach(() => {
	statusMock.mockReset()
})

const redirectTo = (to: string) => ({ options: expect.objectContaining({ to }) })

describe('redirectFromLoginToSetup', () => {
	it('sends a fresh instance to /setup', async () => {
		statusMock.mockResolvedValue({ available: true })
		await expect(redirectFromLoginToSetup()).rejects.toMatchObject(redirectTo('/setup'))
	})

	it('stays on /login once an account exists', async () => {
		statusMock.mockResolvedValue({ available: false })
		await expect(redirectFromLoginToSetup()).resolves.toBeUndefined()
	})

	it('stays on /login when the status cannot be read', async () => {
		statusMock.mockRejectedValue(new Error('offline'))
		await expect(redirectFromLoginToSetup()).resolves.toBeUndefined()
	})
})

describe('redirectFromSetupToLogin', () => {
	it('sends to /login when the wizard is unavailable (account exists, or cloud)', async () => {
		statusMock.mockResolvedValue({ available: false })
		await expect(redirectFromSetupToLogin()).rejects.toMatchObject(redirectTo('/login'))
	})

	it('stays on /setup on a fresh instance', async () => {
		statusMock.mockResolvedValue({ available: true })
		await expect(redirectFromSetupToLogin()).resolves.toBeUndefined()
	})
})
