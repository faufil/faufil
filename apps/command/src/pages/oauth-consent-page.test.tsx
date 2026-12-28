import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

// The page where a person accepts or refuses an Application.
const fetchMock = vi.fn()
const signOutMock = vi.fn()
let session: { user: { email: string } } | null = { user: { email: 'ada@example.test' } }
vi.mock('@/lib/auth-client', () => ({
	authClient: {
		$fetch: (...args: unknown[]) => fetchMock(...args),
		signOut: () => signOutMock(),
		useSession: () => ({ data: session, isPending: false }),
	},
}))

const leavePageMock = vi.fn()
vi.mock('@/lib/oauth-request', async (importOriginal) => ({
	...(await importOriginal<typeof import('@/lib/oauth-request')>()),
	leavePage: (address: string) => leavePageMock(address),
}))

const { I18nextProvider } = await import('react-i18next')
const { OAuthConsentPage } = await import('./oauth-consent-page')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

afterEach(() => {
	session = { user: { email: 'ada@example.test' } }
	fetchMock.mockReset()
	signOutMock.mockReset()
	leavePageMock.mockReset()
})

const FUTURE = Math.floor(Date.now() / 1000) + 600

function openWith(query: Record<string, string>) {
	const params = new URLSearchParams({ client_id: 'faufil-qgis', exp: String(FUTURE), ...query })
	params.set('sig', 'signature')
	window.history.replaceState(null, '', `/oauth/consent?${params}`)
	return params.toString()
}

function answerWith(name: string) {
	fetchMock.mockImplementation(async (path: string) =>
		path === '/oauth2/public-client'
			? { data: { client_name: name }, error: null }
			: { data: { redirect: true, url: 'http://127.0.0.1:4321/callback' }, error: null },
	)
}

function renderPage() {
	const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
	return render(
		<QueryClientProvider client={queryClient}>
			<I18nextProvider i18n={i18n}>
				<OAuthConsentPage />
			</I18nextProvider>
		</QueryClientProvider>,
	)
}

describe('OAuthConsentPage', () => {
	it('shows the Application, the account and the permissions, but not offline_access', async () => {
		openWith({ scope: 'operations:read positions:read offline_access' })
		answerWith('Faufil pour QGIS')
		renderPage()

		expect(
			await screen.findByRole('heading', { name: 'Autoriser Faufil pour QGIS ?' }),
		).toBeTruthy()
		expect(
			screen.getByText('Faufil pour QGIS pourra agir avec votre compte ada@example.test.'),
		).toBeTruthy()
		const items = screen.getAllByRole('listitem').map((item) => item.textContent)
		expect(items).toEqual(['Voir vos opérations', 'Voir les positions des équipes'])
		expect(screen.getByText('Vous pouvez retirer cet accès dans votre profil.')).toBeTruthy()
	})

	it('renders the name as text, never as HTML', async () => {
		openWith({ scope: 'layers:read' })
		answerWith('<img src=x onerror="alert(1)">')
		const { container } = renderPage()

		expect(
			await screen.findByRole('heading', { name: 'Autoriser <img src=x onerror="alert(1)"> ?' }),
		).toBeTruthy()
		expect(container.querySelector('img[src="x"]')).toBeNull()
	})

	it('« Autoriser » sends the signed query back with the accord', async () => {
		const query = openWith({ scope: 'layers:read' })
		answerWith('QGIS')
		renderPage()

		await userEvent.click(await screen.findByRole('button', { name: 'Autoriser' }))
		expect(fetchMock).toHaveBeenCalledWith('/oauth2/consent', {
			method: 'POST',
			body: { accept: true, oauth_query: query },
		})
	})

	it('« Refuser » answers no, so the server returns access_denied to the Application', async () => {
		const query = openWith({ scope: 'layers:read' })
		answerWith('QGIS')
		renderPage()

		await userEvent.click(await screen.findByRole('button', { name: 'Refuser' }))
		expect(fetchMock).toHaveBeenCalledWith('/oauth2/consent', {
			method: 'POST',
			body: { accept: false, oauth_query: query },
		})
	})

	it('« Changer de compte » signs out and signs in again with the same request', async () => {
		const query = openWith({ scope: 'layers:read' })
		answerWith('QGIS')
		renderPage()

		await userEvent.click(await screen.findByRole('button', { name: 'Changer de compte' }))
		expect(signOutMock).toHaveBeenCalled()
		expect(leavePageMock).toHaveBeenCalledWith(`/login?${query}`)
	})

	it('blocks an unknown permission, with no « Autoriser »', async () => {
		openWith({ scope: 'layers:read admin:all' })
		answerWith('QGIS')
		renderPage()

		expect(await screen.findByText(/permission inconnue : admin:all/)).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'Autoriser' })).toBeNull()
	})

	it('says when the request has expired', async () => {
		openWith({ scope: 'layers:read', exp: '100' })
		answerWith('QGIS')
		renderPage()

		expect(await screen.findByText('Cette demande a expiré. Recommencez depuis QGIS.')).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'Autoriser' })).toBeNull()
	})

	it('sends a signed-out person to the sign-in, with the request', async () => {
		session = null
		const query = openWith({ scope: 'layers:read' })
		renderPage()

		await waitFor(() => expect(leavePageMock).toHaveBeenCalledWith(`/login?${query}`))
		expect(fetchMock).not.toHaveBeenCalled()
	})
})
