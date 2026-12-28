import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const navigateMock = vi.fn()
vi.mock('@tanstack/react-router', () => ({
	useNavigate: () => navigateMock,
}))

const signOutMock = vi.fn()
vi.mock('@/lib/auth-client', () => ({
	authClient: { signOut: (...args: unknown[]) => signOutMock(...args) },
}))

const { useSignOut } = await import('./use-sign-out')

afterEach(() => {
	navigateMock.mockClear()
	signOutMock.mockClear()
})

describe('useSignOut', () => {
	it('signs out then navigates to /login', async () => {
		const { result } = renderHook(() => useSignOut())

		await result.current()

		expect(signOutMock).toHaveBeenCalledOnce()
		expect(navigateMock).toHaveBeenCalledWith({ to: '/login' })
	})
})
