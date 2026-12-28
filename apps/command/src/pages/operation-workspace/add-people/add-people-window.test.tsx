import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TRPCClientError } from '@trpc/client'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { MemberRow } from '../dialogs'

// A fake tRPC: every `x.y.queryOptions` / `mutationOptions` / `queryKey` answers from
// `server`, so the real hooks and the real window run against it.
const server = vi.hoisted(() => ({
	queries: {} as Record<string, (input: unknown) => unknown>,
	mutations: {} as Record<string, (input: unknown) => Promise<unknown>>,
	calls: [] as [string, unknown][],
}))
const toastError = vi.hoisted(() => vi.fn())

vi.mock('sonner', () => ({ toast: { error: toastError } }))
vi.mock('@/lib/trpc', () => {
	function node(path: string[]): unknown {
		return new Proxy(() => undefined, {
			get(_target, prop: string) {
				const key = path.join('.')
				if (prop === 'queryKey') return (input: unknown) => [key, input]
				if (prop === 'queryOptions') {
					return (input: unknown, options: object = {}) => ({
						queryKey: [key, input],
						queryFn: async () => (await server.queries[key]?.(input)) ?? [],
						...options,
					})
				}
				if (prop === 'mutationOptions') {
					return (options: object = {}) => ({
						mutationFn: (input: unknown) => {
							server.calls.push([key, input])
							return server.mutations[key]?.(input) ?? Promise.resolve({})
						},
						...options,
					})
				}
				return node([...path, prop])
			},
		})
	}
	return { useTRPC: () => node([]) }
})

const { I18nextProvider } = await import('react-i18next')
const { useAddPeopleWindow } = await import('./use-add-people-window')
const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const MINE = 'org-mine'
const THEIRS = 'org-theirs'
const DAY = 24 * 60 * 60 * 1000

function member(userId: string, userName: string, extra: Partial<MemberRow> = {}): MemberRow {
	return {
		id: `m-${userId}`,
		operationId: 'op',
		userId,
		userName,
		userEmail: `${userId}@example.org`,
		organizationId: MINE,
		role: 'MEMBER',
		isPublicLinkService: false,
		isAgent: false,
		createdAt: '',
		updatedAt: '',
		...extra,
	} as MemberRow
}

const me = member('claire', 'Claire Vernet', { role: 'EDITOR' })
const rose = member('rose', 'Rose Amblard')

function trpcError(code: string, message: string) {
	return TRPCClientError.from({ error: { message, code: -32600, data: { code } } })
}

type HarnessProps = Partial<Parameters<typeof useAddPeopleWindow>[0]>

function Harness(props: HarnessProps) {
	const addPeople = useAddPeopleWindow({
		operationId: 'op',
		owningOrganizationId: MINE,
		myMembership: me,
		isAdmin: false,
		organizations: [{ id: MINE, name: 'APMD' }] as never,
		members: [me, rose],
		activeAssignments: [],
		assets: [],
		teams: [],
		hiddenAssetIds: new Set(),
		canManage: true,
		isReadOnlyViewer: false,
		...props,
	})
	const trigger = addPeople.trigger
	return (
		<div ref={addPeople.anchorRef}>
			{trigger && (
				<button type="button" onClick={(event) => trigger.onOpen(event.currentTarget)}>
					ouvrir
				</button>
			)}
			{addPeople.element}
		</div>
	)
}

let queryClient: QueryClient

function renderHarness(props: HarnessProps = {}) {
	queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
	const view = render(
		<QueryClientProvider client={queryClient}>
			<I18nextProvider i18n={i18n}>
				<Harness {...props} />
			</I18nextProvider>
		</QueryClientProvider>,
	)
	return {
		...view,
		rerenderWith: (next: HarnessProps) =>
			view.rerender(
				<QueryClientProvider client={queryClient}>
					<I18nextProvider i18n={i18n}>
						<Harness {...next} />
					</I18nextProvider>
				</QueryClientProvider>,
			),
	}
}

async function open() {
	await userEvent.click(screen.getByRole('button', { name: 'ouvrir' }))
	return screen.getByRole('dialog', { name: 'Ajouter des personnes' })
}

function field() {
	return screen.getByRole('textbox', { name: 'Nom ou adresses e-mail' })
}

function rowOf(text: string) {
	const row = screen
		.getAllByTestId('add-people-row')
		.find((candidate) => candidate.textContent?.includes(text))
	if (!row) throw new Error(`no line for ${text}`)
	return row
}

function calls(key: string) {
	return server.calls.filter(([name]) => name === key).map(([, input]) => input)
}

beforeEach(() => {
	server.calls.length = 0
	toastError.mockReset()
	server.queries = {
		'operation.get': () => ({ name: 'Veille du massif', status: 'ACTIVE' }),
		'organizationMember.list': () => [
			{ userId: 'nora', userName: 'Nora Sadi', userEmail: 'nora@example.org', isAgent: false },
		],
	}
	server.mutations = {}
})

describe('AddPeopleWindow: the field', () => {
	it('opens with the cursor in the field and the Organization members outside', async () => {
		renderHarness()
		await open()
		expect(document.activeElement).toBe(field())
		expect(await screen.findByText('Nora Sadi')).toBeTruthy()
		expect(screen.getByText("Dans l'organisation APMD")).toBeTruthy()
	})

	it('a list of three addresses pasted with line breaks gives three lines', async () => {
		renderHarness()
		await open()
		fireEvent.paste(field(), {
			clipboardData: { getData: () => 'a@example.org\nb@example.org\r\nc@example.org' },
		})
		expect((field() as HTMLInputElement).value).toBe('a@example.org, b@example.org, c@example.org')
		expect(screen.getAllByTestId('add-people-row')).toHaveLength(3)
	})

	it('a paste mixing names and addresses keeps the addresses and says how many were ignored', async () => {
		renderHarness()
		await open()
		await userEvent.type(field(), 'Paul, a@example.org; Jeanne')
		expect(screen.getByText('2 éléments sans adresse ignorés')).toBeTruthy()
		expect(screen.getAllByTestId('add-people-row')).toHaveLength(1)
	})

	it('more than 50 addresses: says so and the button is inactive', async () => {
		renderHarness()
		await open()
		const many = Array.from({ length: 51 }, (_, index) => `p${index}@example.org`).join(' ')
		fireEvent.change(field(), { target: { value: many } })
		expect(screen.getByText('50 adresses au plus à la fois')).toBeTruthy()
		expect(
			(screen.getByRole('button', { name: 'Inviter 51 personnes' }) as HTMLButtonElement).disabled,
		).toBe(true)
	})

	it('Enter while composing, or on an incomplete address, sends nothing', async () => {
		renderHarness()
		await open()
		fireEvent.change(field(), { target: { value: 'alex@example.org' } })
		fireEvent.keyDown(field(), { key: 'Enter', isComposing: true })
		fireEvent.change(field(), { target: { value: 'paul.drevet@' } })
		expect(screen.getByText('Adresse à compléter')).toBeTruthy()
		fireEvent.keyDown(field(), { key: 'Enter' })
		expect(server.calls).toEqual([])
	})

	it('the one line Enter acts on has the primary button, two lines have none', async () => {
		renderHarness()
		await open()
		const variant = (name: string) =>
			screen.getByRole('button', { name }).getAttribute('data-variant')
		fireEvent.change(field(), { target: { value: 'alex@example.org' } })
		expect(variant('Inviter alex@example.org')).toBe('default')
		fireEvent.change(field(), { target: { value: 'alex@example.org, zoe@example.org' } })
		expect(variant('Inviter alex@example.org')).toBe('outline')
	})

	it('Enter on a single address invites it with the chosen role', async () => {
		renderHarness()
		await open()
		await userEvent.type(field(), 'alex@example.org{Enter}')
		await waitFor(() =>
			expect(calls('operationInvitation.create')).toEqual([
				expect.objectContaining({
					email: 'alex@example.org',
					role: 'MEMBER',
					organizationId: MINE,
				}),
			]),
		)
	})
})

describe('AddPeopleWindow: during the action', () => {
	it('three addresses, one fails: the two others are invited, the failure stays on its line', async () => {
		server.mutations['operationInvitation.create'] = async (input) => {
			if ((input as { email: string }).email === 'b@example.org') {
				throw trpcError('INTERNAL_SERVER_ERROR', "l'e-mail d'invitation n'est pas parti")
			}
			return {}
		}
		renderHarness()
		await open()
		fireEvent.change(field(), { target: { value: 'a@example.org b@example.org c@example.org' } })
		await userEvent.click(screen.getByRole('button', { name: 'Inviter 3 personnes' }))
		await waitFor(() => expect(calls('operationInvitation.create')).toHaveLength(3))
		expect(await within(rowOf('b@example.org')).findByText('E-mail non envoyé')).toBeTruthy()
		expect(
			(
				within(rowOf('b@example.org')).getByRole('button', {
					name: /Réessayer/,
				}) as HTMLButtonElement
			).disabled,
		).toBe(false)
		expect(toastError).not.toHaveBeenCalled()
	})

	it('a double click sends one request only', async () => {
		let release: () => void = () => undefined
		server.mutations['operationMember.addExisting'] = () =>
			new Promise((resolve) => {
				release = () => resolve({})
			})
		renderHarness()
		await open()
		const add = await screen.findByRole('button', { name: 'Ajouter Nora Sadi' })
		await userEvent.dblClick(add)
		expect(within(rowOf('Nora Sadi')).getByText('Ajout…')).toBeTruthy()
		expect(calls('operationMember.addExisting')).toHaveLength(1)
		await act(async () => release())
	})

	it('closing does not stop a send; reopening finds the line in progress', async () => {
		let release: () => void = () => undefined
		server.mutations['operationInvitation.create'] = () =>
			new Promise((resolve) => {
				release = () => resolve({})
			})
		renderHarness()
		await open()
		await userEvent.type(field(), 'alex@example.org{Enter}')
		await userEvent.keyboard('{Escape}')
		expect(screen.queryByRole('dialog')).toBeNull()
		await open()
		expect(within(rowOf('alex@example.org')).getByText('Envoi…')).toBeTruthy()
		await act(async () => release())
		await waitFor(() => expect(screen.getByText("Pas encore dans l'opération")).toBeTruthy())
	})

	it('the trial limit in the middle of a list: the remaining lines take the message, no new call', async () => {
		server.mutations['operationInvitation.create'] = async () => {
			throw trpcError('FORBIDDEN', "limite de 25 participants de l'essai atteinte")
		}
		renderHarness()
		await open()
		fireEvent.change(field(), { target: { value: 'a@example.org b@example.org c@example.org' } })
		await userEvent.click(screen.getByRole('button', { name: 'Inviter 3 personnes' }))
		await waitFor(() =>
			expect(
				screen
					.getAllByTestId('add-people-row')
					.filter((row) => row.textContent?.includes("25 participants au plus pendant l'essai.")),
			).toHaveLength(3),
		)
		expect(calls('operationInvitation.create')).toHaveLength(1)
	})

	it('someone added meanwhile (CONFLICT) is no error: the list reloads', async () => {
		server.mutations['operationMember.addExisting'] = async () => {
			throw trpcError('CONFLICT', 'User is already a member of this Operation')
		}
		renderHarness()
		await open()
		const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
		await userEvent.click(await screen.findByRole('button', { name: 'Ajouter Nora Sadi' }))
		await waitFor(() =>
			expect(invalidate).toHaveBeenCalledWith({
				queryKey: ['operationMember.list', { operationId: 'op' }],
			}),
		)
		expect(within(rowOf('Nora Sadi')).getByText('nora@example.org')).toBeTruthy()
		expect(toastError).not.toHaveBeenCalled()
	})

	it('a right withdrawn while open closes the window with the usual message', async () => {
		const { rerenderWith } = renderHarness()
		await open()
		rerenderWith({ canManage: false })
		expect(screen.queryByRole('dialog')).toBeNull()
		expect(toastError).toHaveBeenCalledWith("Vous n'avez pas les droits pour cette action.")
	})

	it('a cancelled invitation asks first: « Garder » or « Annuler l’invitation »', async () => {
		server.queries['operationInvitation.list'] = () => [
			{
				id: 'inv-1',
				email: 'lucas@example.org',
				role: 'MEMBER',
				organizationId: MINE,
				expiresAt: new Date(Date.now() + 20 * DAY).toISOString(),
			},
		]
		renderHarness()
		await open()
		await userEvent.click(
			await screen.findByRole('button', { name: "Annuler l'invitation de lucas@example.org" }),
		)
		await userEvent.click(screen.getByRole('button', { name: "Annuler l'invitation" }))
		await waitFor(() => expect(calls('operationInvitation.cancel')).toEqual([{ id: 'inv-1' }]))
	})
})

describe('AddPeopleWindow: role and Organization', () => {
	it('the role and the box go back to their defaults at each opening', async () => {
		renderHarness()
		await open()
		await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Rôle' }), 'OBSERVER')
		await userEvent.keyboard('{Escape}')
		await open()
		expect((screen.getByRole('combobox', { name: 'Rôle' }) as HTMLInputElement).value).toBe(
			'MEMBER',
		)
	})

	it('Admin chosen, then « QR code ou lien »: the role becomes Membre and stays so', async () => {
		server.queries['operationJoinLink.list'] = () => []
		server.mutations['operationJoinLink.create'] = async () => ({ id: 'link-1', revokedAt: null })
		renderHarness({ isAdmin: true, myMembership: { ...me, role: 'ADMIN' } })
		await open()
		await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Rôle' }), 'ADMIN')
		await userEvent.click(screen.getByRole('button', { name: 'QR code ou lien' }))
		expect((screen.getByRole('combobox', { name: 'Rôle' }) as HTMLInputElement).value).toBe(
			'MEMBER',
		)
		await userEvent.keyboard('{Escape}')
		expect(screen.getByRole('dialog', { name: 'Ajouter des personnes' })).toBeTruthy()
		expect((screen.getByRole('combobox', { name: 'Rôle' }) as HTMLInputElement).value).toBe(
			'MEMBER',
		)
	})

	it('an Admin without a reference Organization adds nobody directly, invites for the chosen one', async () => {
		const organizations = [
			{ id: MINE, name: 'APMD' },
			{ id: THEIRS, name: 'Secours du Val' },
		] as never
		renderHarness({
			isAdmin: true,
			organizations,
			myMembership: { ...me, role: 'ADMIN', organizationId: null },
		})
		await open()
		expect(screen.queryByText('Nora Sadi')).toBeNull()
		await userEvent.type(field(), 'alex@example.org')
		await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Organisation' }), THEIRS)
		expect(
			(screen.getByLabelText("Ajouter aussi à l'organisation Secours du Val") as HTMLInputElement)
				.checked,
		).toBe(false)
		await userEvent.click(screen.getByRole('button', { name: 'Inviter alex@example.org' }))
		await waitFor(() =>
			expect(calls('operationInvitation.create')).toEqual([
				expect.objectContaining({ organizationId: THEIRS, attachToOrganization: false }),
			]),
		)
	})

	it('an Observateur’s QR code has neither Organization choice nor box', async () => {
		server.queries['operationJoinLink.list'] = () => []
		server.mutations['operationJoinLink.create'] = async () => ({ id: 'link-1', revokedAt: null })
		const organizations = [
			{ id: MINE, name: 'APMD' },
			{ id: THEIRS, name: 'Secours du Val' },
		] as never
		renderHarness({ isAdmin: true, organizations, myMembership: { ...me, role: 'ADMIN' } })
		await open()
		await userEvent.click(screen.getByRole('button', { name: 'QR code ou lien' }))
		await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Rôle' }), 'OBSERVER')
		expect(screen.queryByRole('combobox', { name: 'Organisation' })).toBeNull()
		expect(screen.queryByRole('checkbox')).toBeNull()
		await waitFor(() =>
			expect(calls('operationJoinLink.create').at(-1)).toEqual(
				expect.objectContaining({ role: 'OBSERVER', organizationId: undefined }),
			),
		)
	})
})

describe('AddPeopleWindow: QR code', () => {
	const link = {
		id: '33333333-3333-3333-3333-333333333333',
		role: 'MEMBER',
		organizationId: MINE,
		attachToOrganization: false,
		revokedAt: null,
	}

	it('reopening « QR code ou lien » with the same choices creates no second link', async () => {
		server.queries['operationJoinLink.list'] = () => [link]
		renderHarness()
		await open()
		await userEvent.click(screen.getByRole('button', { name: 'QR code ou lien' }))
		expect(
			((await screen.findByRole('button', { name: 'Copier le lien' })) as HTMLButtonElement)
				.disabled,
		).toBe(false)
		await userEvent.keyboard('{Escape}')
		await userEvent.click(screen.getByRole('button', { name: 'QR code ou lien' }))
		expect(
			((await screen.findByRole('button', { name: 'Copier le lien' })) as HTMLButtonElement)
				.disabled,
		).toBe(false)
		expect(calls('operationJoinLink.create')).toEqual([])
	})

	it('a QR code revoked elsewhere is no longer shown', async () => {
		let links = [link]
		server.queries['operationJoinLink.list'] = () => links
		renderHarness()
		await open()
		await userEvent.click(screen.getByRole('button', { name: 'QR code ou lien' }))
		expect(
			((await screen.findByRole('button', { name: 'Copier le lien' })) as HTMLButtonElement)
				.disabled,
		).toBe(false)
		links = []
		await act(() => queryClient.invalidateQueries({ queryKey: ['operationJoinLink.list'] }))
		expect(await screen.findByText('Ce QR code a été révoqué')).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Créer un nouveau QR code' })).toBeTruthy()
		expect(calls('operationJoinLink.create')).toEqual([])
	})

	it('a closed Operation offers no QR code and no « Affecter », but still adds', async () => {
		server.queries['operation.get'] = () => ({ name: 'Veille', status: 'CLOSED' })
		renderHarness()
		await open()
		expect(await screen.findByRole('button', { name: 'Ajouter Nora Sadi' })).toBeTruthy()
		await waitFor(() =>
			expect(screen.queryByRole('button', { name: 'QR code ou lien' })).toBeNull(),
		)
		await userEvent.type(field(), 'rose')
		expect(within(rowOf('Rose Amblard')).queryByRole('button')).toBeNull()
	})
})

describe('AddPeopleWindow: keyboard and assignment', () => {
	it('Escape closes and gives the focus back to the button', async () => {
		renderHarness()
		await open()
		await userEvent.keyboard('{Escape}')
		expect(screen.queryByRole('dialog')).toBeNull()
		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'ouvrir' }))
	})

	it('an Éditeur of an invited Organization creates « Nouveau moyen à son nom » in his own', async () => {
		const guest = member('guest', 'Gaël Invité', { organizationId: THEIRS })
		renderHarness({
			myMembership: { ...me, organizationId: MINE },
			owningOrganizationId: THEIRS,
			members: [me, guest],
		})
		await open()
		await userEvent.type(field(), 'gael')
		await userEvent.click(screen.getByRole('button', { name: 'Affecter Gaël Invité' }))
		expect(screen.getByRole('heading', { name: 'Affecter Gaël Invité' })).toBeTruthy()
		await userEvent.click(screen.getByRole('button', { name: 'Nouveau moyen à son nom' }))
		await waitFor(() =>
			expect(calls('assignment.createTemporaryAssetForUser')).toEqual([
				expect.objectContaining({ userId: 'guest', organizationId: MINE }),
			]),
		)
	})

	it('Escape in « Affecter » goes back to the list', async () => {
		renderHarness()
		await open()
		await userEvent.type(field(), 'rose')
		await userEvent.click(screen.getByRole('button', { name: 'Affecter Rose Amblard' }))
		await userEvent.keyboard('{Escape}')
		expect(screen.getByRole('dialog', { name: 'Ajouter des personnes' })).toBeTruthy()
	})

	it('a Membre, an Acteur or an Observateur has no button', () => {
		const { rerenderWith } = renderHarness({ canManage: false })
		expect(screen.queryByRole('button', { name: 'ouvrir' })).toBeNull()
		rerenderWith({ canManage: true, isReadOnlyViewer: true })
		expect(screen.queryByRole('button', { name: 'ouvrir' })).toBeNull()
	})

	it('each result is announced to screen readers', async () => {
		renderHarness()
		await open()
		await userEvent.click(await screen.findByRole('button', { name: 'Ajouter Nora Sadi' }))
		expect(await screen.findByText('Ajout fait : Nora Sadi')).toBeTruthy()
	})
})
