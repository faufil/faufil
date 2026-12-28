import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

// « Appareils »: readable names, no button on the device in use, and « Déconnecter les
// autres » only after a confirmation.
const now = new Date()
const sessions = [
	{
		id: 's1',
		createdAt: now,
		updatedAt: now,
		expiresAt: now,
		ipAddress: null,
		userAgent:
			'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36',
		userId: 'u1',
		isCurrent: true,
	},
	{
		id: 's2',
		createdAt: now,
		updatedAt: now,
		expiresAt: now,
		ipAddress: null,
		userAgent: 'okhttp/4.12.0',
		userId: 'u1',
		isCurrent: false,
	},
]
const revokeOthersMine = vi.fn(async () => ({ revoked: 1 }))

vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		session: {
			listMine: {
				queryOptions: () => ({ queryKey: ['listMine'], queryFn: async () => sessions }),
				queryKey: () => ['listMine'],
			},
			revokeMine: { mutationOptions: (o: object) => ({ ...o, mutationFn: async () => {} }) },
			revokeOthersMine: {
				mutationOptions: (o: object) => ({ ...o, mutationFn: () => revokeOthersMine() }),
			},
		},
	}),
}))

const { I18nextProvider } = await import('react-i18next')
const { SessionsSection } = await import('./sessions-section')
const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function renderSection() {
	render(
		<QueryClientProvider client={new QueryClient()}>
			<I18nextProvider i18n={i18n}>
				<SessionsSection id="appareils" />
			</I18nextProvider>
		</QueryClientProvider>,
	)
}

describe('SessionsSection', () => {
	it('names each device, and the one in use has no button', async () => {
		renderSection()
		const current = (await screen.findByText('Chrome sur Linux')).closest('li') as HTMLElement
		expect(within(current).getByText('Cet appareil')).toBeTruthy()
		expect(within(current).queryByRole('button')).toBeNull()
		const phone = screen.getByText('App Terrain sur Android').closest('li') as HTMLElement
		expect(within(phone).getByRole('button', { name: 'Déconnecter' })).toBeTruthy()
	})

	it('signs out the other devices after a confirmation', async () => {
		renderSection()
		fireEvent.click(await screen.findByRole('button', { name: 'Déconnecter les autres' }))
		expect(revokeOthersMine).not.toHaveBeenCalled()
		const dialog = await screen.findByRole('alertdialog')
		expect(within(dialog).getByText(/Cet appareil reste connecté/)).toBeTruthy()
		fireEvent.click(within(dialog).getByRole('button', { name: 'Déconnecter les autres' }))
		await waitFor(() => expect(revokeOthersMine).toHaveBeenCalledTimes(1))
	})
})
