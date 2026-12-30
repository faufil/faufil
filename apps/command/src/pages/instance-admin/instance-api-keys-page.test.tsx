import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

// The instance API keys: Clé, Début, Permission, Limite, Expire, État, Dernier usage.
const named = {
	id: 'k1',
	name: 'Site faufil.org',
	start: 'fau_7k2',
	permissions: ['provisioningInvite:create:TRIAL'],
	ownerUserId: 'u1',
	ownerEmail: 'dana@example.test',
	ownerName: 'Dana Lefèvre',
	createdAt: new Date('2026-12-27T10:00:00Z'),
	lastUsedAt: new Date(Date.now() - 3 * 3_600_000),
	revoked: false,
	expiresAt: null,
	rateLimitPerHour: 60,
}
// An older key: no name, never used, no limit, and an owner without a name.
const bare = {
	...named,
	id: 'k2',
	name: null,
	start: 'fau_9zz',
	ownerName: null,
	lastUsedAt: null,
	rateLimitPerHour: null,
	expiresAt: new Date('2027-03-01T10:00:00Z'),
}
let keys: unknown[] = [named, bare]
const revoke = vi.fn()

vi.mock('@tanstack/react-query', () => ({
	useQuery: () => ({ data: keys, isLoading: false }),
	useMutation: (options: { key: string }) => ({
		mutate: options.key === 'revoke' ? revoke : vi.fn(),
		reset: vi.fn(),
		isPending: false,
		isError: false,
	}),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		instanceApiKey: {
			list: { queryOptions: () => ({}), queryKey: () => ['instanceApiKey'] },
			create: { mutationOptions: (o: object = {}) => ({ ...o, key: 'create' }) },
			revoke: { mutationOptions: (o: object = {}) => ({ ...o, key: 'revoke' }) },
		},
	}),
}))

const { I18nextProvider } = await import('react-i18next')
const { InstanceApiKeysPage } = await import('./instance-api-keys-page')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

afterEach(() => {
	keys = [named, bare]
	revoke.mockReset()
})

function renderPage() {
	return render(
		<I18nextProvider i18n={i18n}>
			<InstanceApiKeysPage />
		</I18nextProvider>,
	)
}

function row(text: string): HTMLElement {
	const cell = screen.getByText(text)
	const tr = cell.closest('tr')
	if (!tr) throw new Error(`no row for ${text}`)
	return tr
}

describe('InstanceApiKeysPage', () => {
	it('names the creator, and writes the limit and the expiry in their own columns', () => {
		renderPage()
		const line = row('Site faufil.org')
		expect(within(line).getByText('Créée par Dana Lefèvre le 27 décembre')).toBeTruthy()
		expect(within(line).getByText('fau_7k2…')).toBeTruthy()
		expect(within(line).getByText('60 par heure')).toBeTruthy()
		expect(within(line).getByText('jamais')).toBeTruthy()
		expect(within(line).getByText('Active')).toBeTruthy()
		expect(within(line).getByText('il y a 3 h')).toBeTruthy()
	})

	it('shows a key without name, never used and without limit', () => {
		renderPage()
		const line = row('Clé sans nom')
		expect(within(line).getByText('Créée par dana@example.test le 27 décembre')).toBeTruthy()
		expect(within(line).getByText('sans limite')).toBeTruthy()
		expect(within(line).getAllByText('jamais')).toHaveLength(1)
		expect(within(line).getByText('01/03/2027')).toBeTruthy()
	})

	it('revokes a key without name, named the same way in the dialog', () => {
		renderPage()
		const trigger = screen.getByRole('button', { name: 'Actions pour Clé sans nom' })
		fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: 'mouse' })
		fireEvent.click(screen.getByRole('menuitem', { name: 'Révoquer' }))
		const dialog = screen.getByRole('alertdialog')
		expect(within(dialog).getByText('Révoquer la clé « Clé sans nom » ?')).toBeTruthy()
		fireEvent.click(within(dialog).getByRole('button', { name: 'Révoquer' }))
		expect(revoke).toHaveBeenCalledWith({ id: 'k2' })
	})

	it('offers to create a key from the empty list', () => {
		keys = []
		renderPage()
		expect(screen.getByText("Aucune clé d'API.")).toBeTruthy()
		expect(screen.getAllByRole('button', { name: 'Créer une clé' })).toHaveLength(2)
	})
})
