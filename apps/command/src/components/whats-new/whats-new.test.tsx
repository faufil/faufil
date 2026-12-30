import { type CommandReleaseNote, createI18nInstance } from '@faufil/i18n'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/auth-client', () => ({ authClient: { signOut: vi.fn() } }))

const { I18nextProvider } = await import('react-i18next')
const { renderWithRouter } = await import('@/test-router')
const { UserMenu } = await import('@/components/user-menu')
const { WhatsNewCard } = await import('./whats-new-card')
const { WhatsNewProvider } = await import('./whats-new-context')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})
afterEach(() => window.localStorage.clear())

const notes: CommandReleaseNote[] = [
	{
		week: '2026-12-28',
		lines: [
			{ icon: 'ruler', fr: 'Mesurez des distances', en: 'Measure distances' },
			{ icon: 'smartphone', fr: 'Ouvrez l’app sur un téléphone', en: 'Open the app on a phone' },
			{ icon: 'at-sign', fr: 'Mentionnez un moyen', en: 'Mention an Asset' },
		],
	},
	{
		week: '2026-12-21',
		lines: [{ icon: 'layers', fr: 'Affichez la carte en 3D', en: 'Show the map in 3D' }],
	},
]
const user = { name: 'Camille Martin', email: 'camille@example.org', image: null }

function renderShell(path = '/organizations/org-1', accountCreatedAt = new Date('2026-01-01')) {
	return renderWithRouter(
		<I18nextProvider i18n={i18n}>
			<WhatsNewProvider accountCreatedAt={accountCreatedAt} notes={notes}>
				<UserMenu user={user} isInstanceManager={false} />
				<WhatsNewCard />
			</WhatsNewProvider>
		</I18nextProvider>,
		path,
	)
}

const card = () => screen.queryByRole('region', { name: 'Nouveautés' })

describe('Nouveautés', () => {
	it('shows the card and the dot while the latest note is new', async () => {
		await renderShell()
		const region = card()
		expect(region).not.toBeNull()
		expect(within(region as HTMLElement).getByText('Mesurez des distances')).toBeTruthy()
		expect(within(region as HTMLElement).getByText('Voir les 3 nouveautés')).toBeTruthy()
		expect(screen.getByTestId('whats-new-dot')).toBeTruthy()
	})

	it('the cross marks the note seen, for good in this browser', async () => {
		const first = await renderShell()
		fireEvent.click(screen.getByRole('button', { name: 'Fermer' }))
		expect(card()).toBeNull()
		expect(screen.queryByTestId('whats-new-dot')).toBeNull()
		first.unmount()
		await renderShell()
		expect(card()).toBeNull()
	})

	it('shows nothing to an account newer than the note', async () => {
		await renderShell('/organizations/org-1', new Date('2027-01-05'))
		expect(card()).toBeNull()
		expect(screen.queryByTestId('whats-new-dot')).toBeNull()
	})

	it.each(['/operations/op-1', '/operations/op-1/messages', '/instance-admin'])(
		'shows neither card nor dot on %s',
		async (path) => {
			await renderShell(path)
			expect(card()).toBeNull()
			expect(screen.queryByTestId('whats-new-dot')).toBeNull()
		},
	)

	it('opens the panel with every week, focus inside, and Escape gives focus back', async () => {
		await renderShell()
		fireEvent.click(screen.getByRole('button', { name: 'Voir les 3 nouveautés' }))
		const panel = await screen.findByRole('dialog', { name: 'Nouveautés' })
		expect(within(panel).getByRole('heading', { name: 'Semaine du 28 décembre 2026' })).toBeTruthy()
		expect(within(panel).getByRole('heading', { name: 'Semaine du 21 décembre 2026' })).toBeTruthy()
		expect(within(panel).getByText('Affichez la carte en 3D')).toBeTruthy()
		const link = within(panel).getByRole('link', { name: 'Lire les notes de version complètes' })
		expect(link.getAttribute('target')).toBe('_blank')
		await waitFor(() => expect(panel.contains(document.activeElement)).toBe(true))
		// Opening counts as seen.
		expect(card()).toBeNull()

		fireEvent.keyDown(document.activeElement as Element, { key: 'Escape' })
		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
		// The card went with its note: focus lands on the account menu, which reopens the panel.
		await waitFor(() =>
			expect(document.activeElement).toBe(screen.getByRole('button', { name: /Camille Martin/ })),
		)
	})

	it('the account menu always has the entry, even once seen', async () => {
		window.localStorage.setItem('faufil-whats-new-seen-week', '2026-12-28')
		await renderShell()
		expect(screen.queryByTestId('whats-new-dot')).toBeNull()
		fireEvent.keyDown(screen.getByRole('button', { name: /Camille Martin/ }), { key: 'Enter' })
		fireEvent.click(await screen.findByRole('menuitem', { name: 'Nouveautés' }))
		expect(await screen.findByRole('dialog', { name: 'Nouveautés' })).toBeTruthy()
	})

	it('shows nothing for an empty file', async () => {
		await renderWithRouter(
			<I18nextProvider i18n={i18n}>
				<WhatsNewProvider accountCreatedAt={new Date('2026-01-01')} notes={[]}>
					<WhatsNewCard />
				</WhatsNewProvider>
			</I18nextProvider>,
			'/organizations/org-1',
		)
		expect(card()).toBeNull()
	})
})
