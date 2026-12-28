import { createI18nInstance } from '@faufil/i18n'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('@tanstack/react-router', () => ({
	getRouteApi: () => ({ useParams: () => ({ operationId: 'op-1' }) }),
}))

const getSessionMock = vi.fn()
vi.mock('@/lib/auth-client', () => ({
	authClient: {
		useSession: () => ({ refetch: vi.fn() }),
		getSession: (...args: unknown[]) => getSessionMock(...args),
	},
}))

vi.mock('./public-operation-workspace', () => ({
	PublicOperationWorkspace: () => null,
}))

// Deferred to after the mocks above, same ordering constraint the mocked
// modules impose everywhere else in this codebase.
const { I18nextProvider } = await import('react-i18next')
const { PublicOperationPage } = await import('./public-operation-page')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

afterEach(() => {
	getSessionMock.mockReset()
	window.location.hash = ''
})

function renderPage() {
	return render(
		<I18nextProvider i18n={i18n}>
			<PublicOperationPage />
		</I18nextProvider>,
	)
}

// A bare/reloaded public link (no `#secret` fragment) falls back to
// "is there already a session?" via `getSession()`. That call can reject
// (network failure) as well as resolve with no session: unhandled, `status`
// stayed at `exchanging` forever, since a `void run()` rejection has nowhere
// to go — the infinite-loading screen from the App PC audit.
describe('PublicOperationPage', () => {
	it('shows an explicit "unavailable" error instead of loading forever when getSession() rejects', async () => {
		getSessionMock.mockRejectedValue(new Error('network down'))
		renderPage()

		expect(screen.getByText('Chargement de la démonstration…')).toBeTruthy()

		await waitFor(() => {
			expect(screen.getByText('Cette démonstration est momentanément inaccessible')).toBeTruthy()
		})
		expect(screen.queryByText('Chargement de la démonstration…')).toBeNull()
		// Not the "invalid link" copy — a transient network failure says nothing
		// about the link itself, so telling the visitor it may have been revoked
		// would be wrong.
		expect(screen.queryByText("Ce lien n'est plus valide")).toBeNull()
	})

	it('retries getSession() from the "unavailable" screen and recovers', async () => {
		getSessionMock.mockRejectedValueOnce(new Error('network down'))
		getSessionMock.mockResolvedValueOnce({ data: { user: { id: 'u1' } } })
		renderPage()

		await waitFor(() => {
			expect(screen.getByText('Cette démonstration est momentanément inaccessible')).toBeTruthy()
		})

		const user = userEvent.setup()
		await user.click(screen.getByRole('button', { name: 'Réessayer' }))

		await waitFor(() => {
			expect(screen.queryByText('Cette démonstration est momentanément inaccessible')).toBeNull()
		})
		expect(getSessionMock).toHaveBeenCalledTimes(2)
	})

	it('renders the workspace when getSession() resolves with a session', async () => {
		getSessionMock.mockResolvedValue({ data: { user: { id: 'u1' } } })
		renderPage()

		await waitFor(() => {
			expect(screen.queryByText('Chargement de la démonstration…')).toBeNull()
		})
		expect(screen.queryByText("Ce lien n'est plus valide")).toBeNull()
	})
})
