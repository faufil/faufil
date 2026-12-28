import { createI18nInstance } from '@faufil/i18n'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

// The « Réglages » page of an Organization (docs/design-refs/2280-parametrage, 08).
const state = vi.hoisted(() => ({
	mutateAsync: vi.fn(async (input: unknown) => input),
	fetchQuery: vi.fn(async () => ({ operationCount: 4 })),
}))
vi.mock('@tanstack/react-query', () => ({
	useQuery: () => ({ data: { estimateVehicleMinutes: null, estimatePedestrianMinutes: null } }),
	useMutation: () => ({ mutate: vi.fn(), mutateAsync: state.mutateAsync, isPending: false }),
	useQueryClient: () => ({
		invalidateQueries: vi.fn(),
		setQueryData: vi.fn(),
		fetchQuery: state.fetchQuery,
	}),
}))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('@/lib/trpc', () => {
	const procedure = {
		mutationOptions: () => ({}),
		queryOptions: (input: unknown) => ({ queryKey: [input] }),
		queryKey: () => [],
	}
	const organization = new Proxy({}, { get: () => procedure })
	return {
		useTRPC: () => ({
			organization,
			organizationMember: { list: procedure },
			position: { estimateMinutes: procedure },
		}),
	}
})

const { I18nextProvider } = await import('react-i18next')
const { PoliciesPanel } = await import('./policies-panel')

const i18n = createI18nInstance('fr')
const ID = '00000000-0000-4000-8000-000000000001'

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})
afterEach(() => {
	state.mutateAsync.mockClear()
	state.fetchQuery.mockClear()
})

type Organization = Parameters<typeof PoliciesPanel>[0]['organization']

function renderPage(overrides: Partial<Organization> = {}) {
	const organization = {
		id: ID,
		name: 'Secours du Val',
		tag: 'SDV',
		logoUrl: null,
		myRole: 'ADMIN',
		retentionWindowDays: null,
		appLockDelaySeconds: null,
		...overrides,
	} as Organization
	return render(
		<I18nextProvider i18n={i18n}>
			<PoliciesPanel organization={organization} />
		</I18nextProvider>,
	)
}

const retention = () =>
	screen.getByRole('combobox', { name: 'Anonymiser après la clôture' }) as HTMLSelectElement
const choose = (value: string) => fireEvent.change(retention(), { target: { value } })
const retentionSaves = () =>
	state.mutateAsync.mock.calls.filter(([input]) => 'retentionWindowDays' in (input as object))

describe('PoliciesPanel', () => {
	it('shows Historique, Position estimée and Supprimer, with 180 days by default', () => {
		renderPage()
		expect(screen.getByRole('heading', { name: 'Réglages' })).toBeTruthy()
		expect(retention().value).toBe('180')
		expect(screen.getByRole('textbox', { name: 'Véhicules' })).toHaveProperty('value', '60')
		expect(screen.getByRole('textbox', { name: 'À pied' })).toHaveProperty('value', '180')
		expect(screen.getByRole('button', { name: 'Supprimer…' })).toBeTruthy()
		expect(screen.queryByText(/verrou/i)).toBeNull()
	})

	it('sends nothing when the page is gone through with the keyboard', () => {
		renderPage()
		for (const control of [
			retention(),
			screen.getByRole('textbox', { name: 'Véhicules' }),
			screen.getByRole('textbox', { name: 'À pied' }),
		]) {
			fireEvent.focus(control)
			fireEvent.keyDown(control, { key: 'Tab' })
			fireEvent.blur(control)
		}
		expect(state.mutateAsync).not.toHaveBeenCalled()
		expect(state.fetchQuery).not.toHaveBeenCalled()
	})

	it('announces the Operations a shorter window anonymizes; keeping it saves nothing', async () => {
		renderPage()
		choose('30')
		expect(await screen.findByRole('heading', { name: 'Passer de 180 à 30 jours ?' })).toBeTruthy()
		expect(screen.getByText('4 Opérations clôturées')).toBeTruthy()
		expect(state.fetchQuery).toHaveBeenCalledWith(
			expect.objectContaining({ queryKey: [{ id: ID, retentionWindowDays: 30 }] }),
		)

		fireEvent.click(screen.getByRole('button', { name: 'Garder 180 jours' }))
		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
		expect(retention().value).toBe('180')
		expect(retentionSaves()).toEqual([])
	})

	it('saves the shorter window once confirmed', async () => {
		renderPage()
		choose('30')
		fireEvent.click(await screen.findByRole('button', { name: 'Passer à 30 jours' }))
		await waitFor(() => expect(retentionSaves()).toEqual([[{ id: ID, retentionWindowDays: 30 }]]))
	})

	it('saves a longer window without asking', async () => {
		renderPage({ retentionWindowDays: 90 })
		choose('365')
		await waitFor(() => expect(retentionSaves()).toEqual([[{ id: ID, retentionWindowDays: 365 }]]))
		expect(state.fetchQuery).not.toHaveBeenCalled()
		expect(screen.queryByRole('dialog')).toBeNull()
	})

	it('stores the default as null, so it follows the default', async () => {
		renderPage({ retentionWindowDays: 30 })
		choose('180')
		await waitFor(() => expect(retentionSaves()).toEqual([[{ id: ID, retentionWindowDays: null }]]))
	})

	it('shows a value outside the list, 0 included', () => {
		renderPage({ retentionWindowDays: 45 })
		expect(retention().selectedOptions[0]?.textContent).toBe('45 jours')
	})

	it('keeps a refused « Autre durée » in the field with the reason, and sends nothing', async () => {
		renderPage()
		choose('other')
		const custom = screen.getByRole('textbox', { name: 'Durée en jours' })
		fireEvent.change(custom, { target: { value: '0' } })
		fireEvent.blur(custom)
		expect(await screen.findByText('Entre 1 et 3 650 jours.')).toBeTruthy()
		expect(custom).toHaveProperty('value', '0')
		expect(state.fetchQuery).not.toHaveBeenCalled()

		fireEvent.change(custom, { target: { value: '45' } })
		await act(async () => fireEvent.keyDown(custom, { key: 'Enter' }))
		expect(await screen.findByRole('heading', { name: 'Passer de 180 à 45 jours ?' })).toBeTruthy()
	})

	it('says when no closed Operation is concerned', async () => {
		state.fetchQuery.mockResolvedValueOnce({ operationCount: 0 })
		renderPage()
		choose('90')
		expect(
			await screen.findByText("Aucune Opération clôturée n'est concernée pour l'instant."),
		).toBeTruthy()
	})

	it.each(['MEMBER', 'EDITOR'] as const)(
		'shows the values to a %s without letting them change, and no deletion',
		(myRole) => {
			renderPage({ myRole, retentionWindowDays: 30 })
			expect(retention().value).toBe('30')
			expect(retention().disabled).toBe(true)
			expect(screen.getByRole('textbox', { name: 'Véhicules' })).toHaveProperty('disabled', true)
			expect(screen.queryByRole('button', { name: 'Supprimer…' })).toBeNull()
		},
	)
})
