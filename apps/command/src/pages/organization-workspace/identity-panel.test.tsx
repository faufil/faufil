import { createI18nInstance } from '@faufil/i18n'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { canManageOrg } from '@/lib/authorization'

// The Identité page (org-05); Read-only for a Membre.
const mutateAsync = vi.fn()
vi.mock('@tanstack/react-query', () => ({
	useMutation: () => ({ mutate: vi.fn(), mutateAsync, isPending: false, error: null }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
vi.mock('@/lib/trpc', () => {
	const procedure = { mutationOptions: () => ({}), queryKey: () => [] }
	return {
		useTRPC: () => ({
			organization: {
				get: procedure,
				list: procedure,
				update: procedure,
			},
		}),
	}
})

const { I18nextProvider } = await import('react-i18next')
const { IdentityPanel } = await import('./identity-panel')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

type Organization = Parameters<typeof IdentityPanel>[0]['organization']

function organization(overrides: Partial<Organization> = {}): Organization {
	return {
		id: '00000000-0000-4000-8000-000000000001',
		name: 'Secours du Val',
		tag: 'SDV',
		logoUrl: null,
		myRole: 'ADMIN',
		retentionWindowDays: null,
		appLockDelaySeconds: null,
		...overrides,
	} as Organization
}

function renderWithI18n(node: React.ReactNode) {
	return render(<I18nextProvider i18n={i18n}>{node}</I18nextProvider>)
}

describe('IdentityPanel', () => {
	beforeEach(() => mutateAsync.mockReset())

	function renderIdentity(org: Organization) {
		return renderWithI18n(<IdentityPanel organization={org} canManage={canManageOrg(org.myRole)} />)
	}

	it('stands the sigle in for a missing logo', () => {
		renderIdentity(organization())
		expect(screen.getByText('SDV')).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Changer le logo' })).toBeTruthy()
		expect(screen.getByRole('textbox', { name: 'Sigle' })).toHaveProperty('value', 'SDV')
	})

	it('shows the logo when there is one', () => {
		renderIdentity(organization({ logoUrl: 'https://example.test/l.png' }))
		expect(screen.queryByText('SDV')).toBeNull()
		expect(screen.getByRole('button', { name: "Retirer l'image" })).toBeTruthy()
	})

	// `organization.update` is Admin-or-Éditeur on the server.
	it('shows a Membre the values with nothing to change', () => {
		renderIdentity(organization({ myRole: 'MEMBER', logoUrl: 'https://example.test/l.png' }))
		expect(screen.getByRole('textbox', { name: 'Nom' })).toHaveProperty('value', 'Secours du Val')
		expect(screen.getByRole('textbox', { name: 'Nom' })).toHaveProperty('disabled', true)
		expect(screen.getByRole('textbox', { name: 'Sigle' })).toHaveProperty('value', 'SDV')
		expect(screen.getByRole('textbox', { name: 'Sigle' })).toHaveProperty('disabled', true)
		for (const name of ['Enregistrer', 'Changer le logo', "Retirer l'image"]) {
			expect(screen.queryByRole('button', { name })).toBeNull()
		}
		expect(screen.queryByLabelText('Logo')).toBeNull()
		expect(
			screen.getByText('Seuls un Admin ou un Éditeur peuvent modifier ces informations.'),
		).toBeTruthy()
	})

	// Each value saves on its own, trimmed, and alone.
	it.each(['ADMIN', 'EDITOR'] as const)('lets an %s save the name', async (myRole) => {
		renderIdentity(organization({ myRole }))
		expect(screen.queryByText(/Seuls un Admin/)).toBeNull()
		expect(screen.queryByRole('button', { name: 'Enregistrer' })).toBeNull()
		const name = screen.getByRole('textbox', { name: 'Nom' })
		await userEvent.clear(name)
		await userEvent.type(name, ' Secours du Mont {Enter}')
		await waitFor(() =>
			expect(mutateAsync).toHaveBeenCalledWith({
				id: '00000000-0000-4000-8000-000000000001',
				name: 'Secours du Mont',
			}),
		)
		expect(await screen.findByText('Enregistré')).toBeTruthy()
	})

	it('refuses a name made of spaces, and keeps it in the field', async () => {
		renderIdentity(organization())
		const name = screen.getByRole('textbox', { name: 'Nom' }) as HTMLInputElement
		await userEvent.clear(name)
		await userEvent.type(name, '   ')
		await userEvent.tab()
		expect(mutateAsync).not.toHaveBeenCalled()
		expect(name.value).toBe('   ')
		expect(name.getAttribute('aria-invalid')).toBe('true')
	})

	it('saves the tag on its own', async () => {
		renderIdentity(organization())
		const tag = screen.getByRole('textbox', { name: 'Sigle' })
		await userEvent.clear(tag)
		await userEvent.type(tag, 'SDM')
		await userEvent.tab()
		expect(mutateAsync).toHaveBeenCalledWith({
			id: '00000000-0000-4000-8000-000000000001',
			tag: 'SDM',
		})
	})

	it('saves the removal of the logo at once', async () => {
		renderIdentity(organization({ logoUrl: 'https://example.test/l.png' }))
		await userEvent.click(screen.getByRole('button', { name: "Retirer l'image" }))
		expect(mutateAsync).toHaveBeenCalledWith({
			id: '00000000-0000-4000-8000-000000000001',
			logoUrl: null,
		})
	})
})
