import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'

// A chainable stand-in for `useTRPC()`'s proxy: every property access returns
// another one of itself, except `.queryOptions`, which returns a function —
// enough for `trpc.operation.get.queryOptions({...})` and friends to resolve
// without throwing. What each call is actually given doesn't matter here:
// `useQueryMock` below ignores its arguments and returns a fixed value.
function makeTrpcProxy(): unknown {
	return new Proxy(() => {}, {
		get(_target, prop) {
			if (prop === 'queryOptions') return () => ({})
			return makeTrpcProxy()
		},
	})
}

const useQueryMock = vi.fn()
vi.mock('@tanstack/react-query', () => ({
	useQuery: (...args: unknown[]) => useQueryMock(...args),
}))

vi.mock('@/lib/trpc', () => ({
	useTRPC: () => makeTrpcProxy(),
}))

vi.mock('@/lib/auth-client', () => ({
	authClient: { useSession: () => ({ data: null }) },
}))

// Deferred to after the mocks above, same ordering constraint the mocked
// modules impose everywhere else in this codebase.
const { I18nextProvider } = await import('react-i18next')
const { PublicOperationWorkspace } = await import('./public-operation-workspace')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function renderWorkspace() {
	return render(
		<I18nextProvider i18n={i18n}>
			<PublicOperationWorkspace operationId="op-1" />
		</I18nextProvider>,
	)
}

// `operation.get` erroring (network, 500) left `operation` `undefined`
// forever: `operationNotFound` only fires on a confirmed-missing `null`
// (not on an error), so an errored query fell through to the ordinary
// "still loading" case and rendered nothing, permanently — the blank page
// from the App PC audit, the surface shown to a prospect. Locks in
// the fix: an errored query renders an explicit retry screen instead.
describe('PublicOperationWorkspace', () => {
	it('shows an explicit error with a retry action instead of a blank page', async () => {
		const refetchMock = vi.fn()
		useQueryMock.mockReturnValue({ data: undefined, isError: true, refetch: refetchMock })

		renderWorkspace()

		expect(screen.getByText('Cette démonstration est momentanément inaccessible')).toBeTruthy()

		const user = userEvent.setup()
		await user.click(screen.getByRole('button', { name: 'Réessayer' }))
		expect(refetchMock).toHaveBeenCalledTimes(1)
	})

	it('renders nothing but a blank shell while genuinely still loading (not an error)', () => {
		useQueryMock.mockReturnValue({ data: undefined, isError: false, refetch: vi.fn() })

		const { container } = renderWorkspace()

		expect(screen.queryByText('Cette démonstration est momentanément inaccessible')).toBeNull()
		expect(container.textContent).toBe('')
	})
})
