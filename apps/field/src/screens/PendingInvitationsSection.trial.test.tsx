import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { I18nextProvider } from 'react-i18next'
import { Linking, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { Text } from '../components/Text'
import { PendingInvitationsSection } from './PendingInvitationsSection'

// An invitation received by email to a trial Operation shows, before joining, what
// the QR code shows: who invites, what is shared, and the report link.
const baseInvitation = {
	id: 'invitation-1',
	operationId: 'op-1',
	operationName: 'Essai du samedi',
	role: 'ACTEUR',
	organizationName: 'Club des Crêtes',
	organizationLogoUrl: null,
}
let mockInvitations: Array<typeof baseInvitation & { trial?: boolean }> = []
const mockAccept = jest.fn(async (_input: { id: string }) => undefined)

jest.mock('../lib/trpc', () => {
	const mutation = (fn: unknown) => ({
		mutationOptions: (opts?: Record<string, unknown>) => ({ ...(opts ?? {}), mutationFn: fn }),
	})
	return {
		useTRPC: () => ({
			operationMember: { listMine: { queryKey: () => ['listMine'] } },
			operationInvitation: {
				listMine: {
					queryOptions: () => ({
						queryKey: ['invitationsListMine'],
						queryFn: () => Promise.resolve(mockInvitations),
						initialData: mockInvitations,
					}),
					queryKey: () => ['invitationsListMine'],
				},
				accept: mutation((input: { id: string }) => mockAccept(input)),
				decline: mutation(jest.fn()),
			},
			organizationInvitation: {
				listMine: {
					queryOptions: () => ({
						queryKey: ['orgInvitationsListMine'],
						queryFn: () => Promise.resolve([]),
						initialData: [],
					}),
					queryKey: () => ['orgInvitationsListMine'],
				},
				accept: mutation(jest.fn()),
				decline: mutation(jest.fn()),
			},
		}),
	}
})

const i18n = createI18nInstance('fr')
let activeRenderer: TestRenderer.ReactTestRenderer | null = null

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

beforeEach(() => {
	mockAccept.mockClear()
})

afterEach(async () => {
	await act(() => activeRenderer?.unmount())
	activeRenderer = null
})

async function flush() {
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 0))
	})
}

async function renderSection() {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { gcTime: 0, retry: false }, mutations: { gcTime: 0 } },
	})
	await act(() => {
		activeRenderer = TestRenderer.create(
			<I18nextProvider i18n={i18n}>
				<QueryClientProvider client={queryClient}>
					<PendingInvitationsSection />
				</QueryClientProvider>
			</I18nextProvider>,
		)
	})
	await flush()
	if (!activeRenderer) throw new Error('not rendered')
	return activeRenderer
}

function texts(renderer: TestRenderer.ReactTestRenderer): unknown[] {
	return renderer.root.findAllByType(Text).map((node) => node.props.children)
}

function pressByLabel(renderer: TestRenderer.ReactTestRenderer, label: string) {
	const button = renderer.root
		.findAllByType(TouchableOpacity)
		.find((el) => el.props.accessibilityLabel === label)
	if (!button) throw new Error(`no button « ${label} »`)
	return act(async () => {
		button.props.onPress()
		await new Promise((resolve) => setTimeout(resolve, 0))
	})
}

function sheets(renderer: TestRenderer.ReactTestRenderer) {
	return renderer.root.findAll((node) => node.props.testID === 'trial-invitation-sheet')
}

describe('invitation par e-mail à une Opération d’essai', () => {
	it('« Accepter » montre qui invite, ce qui est partagé et le signalement, sans rejoindre', async () => {
		mockInvitations = [{ ...baseInvitation, trial: true }]
		const renderer = await renderSection()

		await pressByLabel(renderer, 'Accepter l’invitation « Essai du samedi »')

		expect(mockAccept).not.toHaveBeenCalled()
		expect(sheets(renderer).length).toBeGreaterThan(0)
		const shown = texts(renderer)
		expect(shown).toContain('Club des Crêtes vous invite à rejoindre')
		expect(shown).toContain('Votre position est partagée')
		expect(shown).toContain('Opération de 24 heures maximum')
		expect(shown).toContain('Signaler un usage abusif')
	})

	it('« Rejoindre » accepte l’invitation', async () => {
		mockInvitations = [{ ...baseInvitation, trial: true }]
		const renderer = await renderSection()
		await pressByLabel(renderer, 'Accepter l’invitation « Essai du samedi »')

		const join = renderer.root.find((node) => node.props.testID === 'trial-invitation-join')
		await act(async () => {
			join.props.onPress()
			await new Promise((resolve) => setTimeout(resolve, 0))
		})

		expect(mockAccept.mock.calls[0]?.[0]).toEqual({ id: 'invitation-1' })
	})

	it('le signalement ouvre un e-mail qui porte l’Opération', async () => {
		const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
		mockInvitations = [{ ...baseInvitation, trial: true }]
		const renderer = await renderSection()
		await pressByLabel(renderer, 'Accepter l’invitation « Essai du samedi »')

		const report = renderer.root
			.findAllByType(TouchableOpacity)
			.find(
				(el) => el.findAll((node) => node.props?.children === 'Signaler un usage abusif').length,
			)
		await act(async () => report?.props.onPress())

		expect(openURL).toHaveBeenCalledWith(expect.stringContaining('op-1'))
		openURL.mockRestore()
	})

	it.each([
		['pas un essai', { trial: false }],
		['serveur plus ancien, sans `trial`', {}],
	])('%s : « Accepter » rejoint directement, comme avant', async (_label, extra) => {
		mockInvitations = [{ ...baseInvitation, ...extra }]
		const renderer = await renderSection()

		await pressByLabel(renderer, 'Accepter l’invitation « Essai du samedi »')

		expect(mockAccept.mock.calls[0]?.[0]).toEqual({ id: 'invitation-1' })
		expect(sheets(renderer)).toHaveLength(0)
	})
})
