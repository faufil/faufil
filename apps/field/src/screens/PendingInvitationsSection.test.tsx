import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { I18nextProvider } from 'react-i18next'
import { TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { Pill } from '../components/Pill'
import { Text } from '../components/Text'
import { __resetLiaisonForTests, recordTransport } from '../lib/liaison-store'
import type { ColorScheme } from '../theme'
import { lightOnlyColors, paintsDarkSurface, withScheme } from '../theme/dark-render.test-harness'
import { PendingInvitationsSection } from './PendingInvitationsSection'

// Pending Operation Invitations surfaced on this component.
const invitationsFixture = [
	{ id: 'invitation-1', operationName: 'Trail des Cimes', role: 'MEMBER' },
]
// Two rows, for the per-id pending-state scoping tests below.
const twoInvitationsFixture = [
	{ id: 'invitation-1', operationName: 'Trail des Cimes', role: 'MEMBER' },
	{ id: 'invitation-2', operationName: 'Course de Nuit', role: 'MEMBER' },
]
let mockInvitationsData: typeof invitationsFixture | undefined = []
let mockInvitationsInitialData: typeof invitationsFixture | undefined = []
// `undefined` means "query never resolves within the test" (simulating offline) — not
// a resolved-to-undefined query, which react-query itself rejects as invalid. Each
// such promise's own reject is collected here so `afterEach` can settle it, rather
// than leaving a genuinely-dangling promise as a Jest open handle.
const pendingInvitationsQueryRejects: Array<(reason: unknown) => void> = []
const mockAcceptInvitation = jest.fn(async (_input: { id: string }) => undefined)
const mockDeclineInvitation = jest.fn(async (_input: { id: string }) => undefined)

// Pending Organization Invitations, same surface, above the
// Operation Invitations above: joining the Organization is the precondition for
// ever being handed an Operation, so it has to resolve first.
const orgInvitationsFixture = [
	{ id: 'org-invitation-1', organizationName: 'Secours du Val', role: 'MEMBER' },
]
let mockOrgInvitationsData: typeof orgInvitationsFixture | undefined = []
let mockOrgInvitationsInitialData: typeof orgInvitationsFixture | undefined = []
const pendingOrgInvitationsQueryRejects: Array<(reason: unknown) => void> = []
const mockAcceptOrgInvitation = jest.fn(async (_input: { id: string }) => undefined)
const mockDeclineOrgInvitation = jest.fn(async (_input: { id: string }) => undefined)

jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		// Only ever read for its `queryKey()` here — the invalidation target after an
		// accept, not something this component's own tests need to resolve.
		operationMember: { listMine: { queryKey: () => ['listMine'] } },
		// No server change: the same `operationInvitation` procedures the App PC's
		// "Mes opérations" page already consumes (my-operations-page.tsx).
		operationInvitation: {
			listMine: {
				queryOptions: () => ({
					queryKey: ['invitationsListMine'],
					// `undefined` simulates "hasn't resolved yet" (e.g. offline) without ever
					// resolving to `undefined`, which react-query itself rejects. Reads the
					// mutable var live (not a captured local) so a refetch after
					// `invalidateQueries` picks up whatever a mutation just changed it to.
					queryFn: () =>
						mockInvitationsData === undefined
							? new Promise<never>((_resolve, reject) => {
									pendingInvitationsQueryRejects.push(reject)
								})
							: Promise.resolve(mockInvitationsData),
					initialData: mockInvitationsInitialData,
				}),
				queryKey: () => ['invitationsListMine'],
			},
			accept: {
				mutationOptions: (opts?: Record<string, unknown>) => ({
					...(opts ?? {}),
					mutationFn: mockAcceptInvitation,
				}),
			},
			decline: {
				mutationOptions: (opts?: Record<string, unknown>) => ({
					...(opts ?? {}),
					mutationFn: mockDeclineInvitation,
				}),
			},
		},
		// Same shape/idiom as operationInvitation above, one level up
		// (Organization rather than Operation).
		organizationInvitation: {
			listMine: {
				queryOptions: () => ({
					queryKey: ['orgInvitationsListMine'],
					queryFn: () =>
						mockOrgInvitationsData === undefined
							? new Promise<never>((_resolve, reject) => {
									pendingOrgInvitationsQueryRejects.push(reject)
								})
							: Promise.resolve(mockOrgInvitationsData),
					initialData: mockOrgInvitationsInitialData,
				}),
				queryKey: () => ['orgInvitationsListMine'],
			},
			accept: {
				mutationOptions: (opts?: Record<string, unknown>) => ({
					...(opts ?? {}),
					mutationFn: mockAcceptOrgInvitation,
				}),
			},
			decline: {
				mutationOptions: (opts?: Record<string, unknown>) => ({
					...(opts ?? {}),
					mutationFn: mockDeclineOrgInvitation,
				}),
			},
		},
	}),
}))

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

beforeEach(() => {
	mockInvitationsData = []
	mockInvitationsInitialData = []
	mockOrgInvitationsData = []
	mockOrgInvitationsInitialData = []
	mockAcceptInvitation.mockClear()
	mockDeclineInvitation.mockClear()
	mockAcceptOrgInvitation.mockClear()
	mockDeclineOrgInvitation.mockClear()
})

let activeRenderer: TestRenderer.ReactTestRenderer | null = null

afterEach(async () => {
	if (activeRenderer) {
		await act(() => {
			activeRenderer?.unmount()
		})
	}
	activeRenderer = null
	// Settle any never-resolving `operationInvitation.listMine` query promise
	// left over from an offline-simulation test, so it doesn't linger as a Jest open
	// handle past this file's own tests. The renderer is already unmounted above, so
	// nothing observes the resulting query error — this is teardown only.
	const rejects = pendingInvitationsQueryRejects.splice(0)
	if (rejects.length > 0) {
		await act(async () => {
			for (const reject of rejects) reject(new Error('test teardown'))
			await new Promise((resolve) => setTimeout(resolve, 0))
		})
	}
	// Same teardown, for the Organization Invitations query.
	const orgRejects = pendingOrgInvitationsQueryRejects.splice(0)
	if (orgRejects.length > 0) {
		await act(async () => {
			for (const reject of orgRejects) reject(new Error('test teardown'))
			await new Promise((resolve) => setTimeout(resolve, 0))
		})
	}
})

// Same reasoning as OperationPickerScreen.test.tsx's own renderScreen: react-query's
// notifyManager batches its observer notifications through a scheduled callback
// rather than delivering `initialData` synchronously all the way through to
// "success" status — one flushed tick after the initial render lets that batch
// land before assertions run.
async function renderSection(scheme?: ColorScheme) {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { gcTime: 0, retry: false }, mutations: { gcTime: 0 } },
	})
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(
			withScheme(
				scheme,
				<I18nextProvider i18n={i18n}>
					<QueryClientProvider client={queryClient}>
						<PendingInvitationsSection />
					</QueryClientProvider>
				</I18nextProvider>,
			),
		)
	})
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 0))
	})
	activeRenderer = renderer
	return renderer
}

function allTexts(renderer: TestRenderer.ReactTestRenderer): string[] {
	return renderer.root.findAllByType(Text).map((node) => node.props.children)
}

// Buttons are found by their new `accessibilityLabel` (which names the
// invitation) rather than by their visible text, since the visible text swaps to an
// `ActivityIndicator` while the button's own mutation is in flight.
function findButtonByAccessibilityLabel(renderer: TestRenderer.ReactTestRenderer, label: string) {
	return renderer.root
		.findAllByType(TouchableOpacity)
		.find((el) => el.props.accessibilityLabel === label)
}

// An Operation Invitation accepted/declined from the App Terrain
// itself, no email round-trip through the App PC required.
describe('PendingInvitationsSection operation invitations', () => {
	it('shows a pending invitation above the operation list, with the operation name and proposed role', async () => {
		mockInvitationsData = invitationsFixture
		mockInvitationsInitialData = invitationsFixture
		const renderer = await renderSection()
		const texts = allTexts(renderer)
		expect(texts).toContain('Invitations en attente')
		expect(texts).toContain('Trail des Cimes')
		expect(texts).toContain('Membre')
		expect(texts).toContain('Accepter')
		expect(texts).toContain('Refuser')
	})

	it('shows no section at all when there is no pending invitation', async () => {
		// beforeEach already sets mockInvitationsData/InitialData to [].
		const renderer = await renderSection()
		expect(allTexts(renderer)).not.toContain('Invitations en attente')
	})

	// Consentement et hors réseau — the query never resolves offline (paused, per
	// /§5); the section must not show an error or a misleading empty list.
	it('shows no section, no error and no empty placeholder while the invitations query has not resolved', async () => {
		mockInvitationsData = undefined
		mockInvitationsInitialData = undefined
		const renderer = await renderSection()
		const texts = allTexts(renderer)
		expect(texts).not.toContain('Invitations en attente')
		expect(texts.some((text) => typeof text === 'string' && /erreur/i.test(text))).toBe(false)
	})

	it('declining removes the invitation from the list and marks it DECLINED server-side', async () => {
		mockInvitationsData = invitationsFixture
		mockInvitationsInitialData = invitationsFixture
		mockDeclineInvitation.mockImplementationOnce(async () => {
			mockInvitationsData = []
			return undefined
		})
		const renderer = await renderSection()

		const declineButton = renderer.root
			.findAllByType(TouchableOpacity)
			.find((el) => el.findAll((node) => node.props?.children === 'Refuser').length > 0)
		expect(declineButton).toBeDefined()
		await act(async () => {
			declineButton?.props.onPress()
			await new Promise((resolve) => setTimeout(resolve, 0))
			await new Promise((resolve) => setTimeout(resolve, 0))
		})

		expect(mockDeclineInvitation.mock.calls[0]?.[0]).toEqual({ id: 'invitation-1' })
		expect(allTexts(renderer)).not.toContain('Invitations en attente')
	})
})

// An Organization Invitation accepted/declined from the App
// Terrain, above the Operation Invitations: joining the Organization
// is the precondition, so its row sits above.
describe('PendingInvitationsSection organization invitations', () => {
	it('shows a pending organization invitation above the operation list, with the organization name, proposed role and a distinguishing kind label', async () => {
		mockOrgInvitationsData = orgInvitationsFixture
		mockOrgInvitationsInitialData = orgInvitationsFixture
		const renderer = await renderSection()
		const texts = allTexts(renderer)
		expect(texts).toContain('Invitations en attente')
		expect(texts).toContain('Secours du Val')
		expect(texts).toContain('Membre')
		expect(texts).toContain('Organisation')
		expect(texts).toContain('Accepter')
		expect(texts).toContain('Refuser')
	})

	it('shows the organization invitation above the operation invitation when both are pending', async () => {
		mockOrgInvitationsData = orgInvitationsFixture
		mockOrgInvitationsInitialData = orgInvitationsFixture
		mockInvitationsData = invitationsFixture
		mockInvitationsInitialData = invitationsFixture
		const renderer = await renderSection()
		const orderedTexts = allTexts(renderer).filter((text) => typeof text === 'string')
		const orgRowIndex = orderedTexts.indexOf('Secours du Val')
		const operationRowIndex = orderedTexts.indexOf('Trail des Cimes')
		expect(orgRowIndex).toBeGreaterThanOrEqual(0)
		expect(operationRowIndex).toBeGreaterThan(orgRowIndex)
		// AC — the two natures are distinguishable at a glance: beyond the label
		// text, there is a genuinely different pill color (not the mere presence of
		// two different strings a reader has to actually read).
		expect(orderedTexts).toContain('Organisation')
		expect(orderedTexts).toContain('Opération')
		const kindPills = renderer.root
			.findAllByType(Pill)
			.filter((el) => el.props.label === 'Organisation' || el.props.label === 'Opération')
		const orgPill = kindPills.find((el) => el.props.label === 'Organisation')
		const operationPill = kindPills.find((el) => el.props.label === 'Opération')
		expect(orgPill?.props.backgroundColor).toBeDefined()
		expect(orgPill?.props.backgroundColor).not.toEqual(operationPill?.props.backgroundColor)
	})

	it('shows no section at all when there is no pending invitation of either kind', async () => {
		// beforeEach already sets both mock*Data/InitialData to [].
		const renderer = await renderSection()
		expect(allTexts(renderer)).not.toContain('Invitations en attente')
	})

	it('shows no section, no error and no empty placeholder while the organization invitations query has not resolved', async () => {
		mockOrgInvitationsData = undefined
		mockOrgInvitationsInitialData = undefined
		const renderer = await renderSection()
		const texts = allTexts(renderer)
		expect(texts).not.toContain('Invitations en attente')
		expect(texts.some((text) => typeof text === 'string' && /erreur/i.test(text))).toBe(false)
	})

	it('accepting removes the organization invitation from the list, without granting any Operation', async () => {
		mockOrgInvitationsData = orgInvitationsFixture
		mockOrgInvitationsInitialData = orgInvitationsFixture
		// Simulates the server-side effect of `organizationInvitation.accept`: the
		// invitation is gone. Unlike accepting an Operation Invitation, this never
		// adds anything to `operationMember.listMine` — joining the Organization
		// grants no Operation by itself.
		mockAcceptOrgInvitation.mockImplementationOnce(async () => {
			mockOrgInvitationsData = []
			return undefined
		})
		const renderer = await renderSection()

		const acceptButton = renderer.root
			.findAllByType(TouchableOpacity)
			.find((el) => el.findAll((node) => node.props?.children === 'Accepter').length > 0)
		expect(acceptButton).toBeDefined()
		await act(async () => {
			acceptButton?.props.onPress()
			await new Promise((resolve) => setTimeout(resolve, 0))
			await new Promise((resolve) => setTimeout(resolve, 0))
		})

		expect(mockAcceptOrgInvitation.mock.calls[0]?.[0]).toEqual({ id: 'org-invitation-1' })
		const texts = allTexts(renderer)
		expect(texts).not.toContain('Invitations en attente')
		expect(texts).not.toContain('Secours du Val')
	})

	it('declining removes the organization invitation from the list and marks it DECLINED server-side', async () => {
		mockOrgInvitationsData = orgInvitationsFixture
		mockOrgInvitationsInitialData = orgInvitationsFixture
		mockDeclineOrgInvitation.mockImplementationOnce(async () => {
			mockOrgInvitationsData = []
			return undefined
		})
		const renderer = await renderSection()

		const declineButton = renderer.root
			.findAllByType(TouchableOpacity)
			.find((el) => el.findAll((node) => node.props?.children === 'Refuser').length > 0)
		expect(declineButton).toBeDefined()
		await act(async () => {
			declineButton?.props.onPress()
			await new Promise((resolve) => setTimeout(resolve, 0))
			await new Promise((resolve) => setTimeout(resolve, 0))
		})

		expect(mockDeclineOrgInvitation.mock.calls[0]?.[0]).toEqual({ id: 'org-invitation-1' })
		expect(allTexts(renderer)).not.toContain('Invitations en attente')
	})

	// The two natures never swap actions — pressing the operation invitation's
	// own accept/decline must never reach the organization mutation, and vice
	// versa.
	it('never mixes up actions between an organization invitation and an operation invitation shown together', async () => {
		mockOrgInvitationsData = orgInvitationsFixture
		mockOrgInvitationsInitialData = orgInvitationsFixture
		mockInvitationsData = invitationsFixture
		mockInvitationsInitialData = invitationsFixture
		const renderer = await renderSection()

		const acceptButtons = renderer.root
			.findAllByType(TouchableOpacity)
			.filter((el) => el.findAll((node) => node.props?.children === 'Accepter').length > 0)
		expect(acceptButtons).toHaveLength(2)

		await act(async () => {
			acceptButtons[0]?.props.onPress()
			await new Promise((resolve) => setTimeout(resolve, 0))
			await new Promise((resolve) => setTimeout(resolve, 0))
		})
		// Exactly one of the two mutations fired, and it carries the right id for
		// whichever row was actually first in render order (organization, per the
		// ordering test above).
		expect(mockAcceptOrgInvitation.mock.calls[0]?.[0]).toEqual({ id: 'org-invitation-1' })
		expect(mockAcceptInvitation).not.toHaveBeenCalled()
	})
})

// The offline check itself and the offline-vs-refusal message split are unit-tested
// against `runLiaisonGatedAction` directly (mutation-liaison-feedback.test.ts) — this
// covers only that PendingInvitationsSection actually wires the Liaison into it: the
// freeze this ticket fixes (`isPending` stuck forever behind react-query's default
// `networkMode: 'online'`) is exactly what firing zero mutations while offline avoids.
describe('PendingInvitationsSection offline', () => {
	afterEach(() => {
		__resetLiaisonForTests()
	})

	it('shows a readable message and never calls the mutation when accepting while the Liaison is lost', async () => {
		recordTransport(false)
		mockInvitationsData = invitationsFixture
		mockInvitationsInitialData = invitationsFixture
		const renderer = await renderSection()

		const acceptButton = findButtonByAccessibilityLabel(
			renderer,
			'Accepter l’invitation « Trail des Cimes »',
		)
		await act(async () => {
			acceptButton?.props.onPress()
			await new Promise((resolve) => setTimeout(resolve, 0))
		})

		expect(mockAcceptInvitation).not.toHaveBeenCalled()
		expect(allTexts(renderer)).toContain(
			'Aucune connexion au serveur pour l’instant. Réessayez une fois la Liaison rétablie.',
		)
	})
})

// A single shared `isPending` used to disable every row the moment any one of
// them was acted on. Two rows, one mutation in flight: only the row actually running
// reacts.
describe('PendingInvitationsSection per-row pending state', () => {
	function expectDisabled(
		renderer: TestRenderer.ReactTestRenderer,
		label: string,
		disabled: boolean,
	) {
		expect(findButtonByAccessibilityLabel(renderer, label)?.props.accessibilityState).toEqual({
			disabled,
		})
	}

	it('disables only the row whose own mutation is in flight, leaving every other row untouched', async () => {
		mockInvitationsData = twoInvitationsFixture
		mockInvitationsInitialData = twoInvitationsFixture
		let resolveAccept!: () => void
		mockAcceptInvitation.mockImplementationOnce(
			() =>
				new Promise<undefined>((resolve) => {
					resolveAccept = () => resolve(undefined)
				}),
		)
		const renderer = await renderSection()

		const firstAccept = findButtonByAccessibilityLabel(
			renderer,
			'Accepter l’invitation « Trail des Cimes »',
		)
		await act(async () => {
			firstAccept?.props.onPress()
			await new Promise((resolve) => setTimeout(resolve, 0))
		})

		// Both buttons of the row actually in flight disable together (closes the
		// accept/decline race on the same invitation)...
		expectDisabled(renderer, 'Accepter l’invitation « Trail des Cimes »', true)
		expectDisabled(renderer, 'Refuser l’invitation « Trail des Cimes »', true)
		// ...but the other invitation's row is entirely unaffected.
		expectDisabled(renderer, 'Accepter l’invitation « Course de Nuit »', false)
		expectDisabled(renderer, 'Refuser l’invitation « Course de Nuit »', false)

		// Settle the in-flight mutation so nothing leaks into the next test.
		await act(async () => {
			resolveAccept()
			await new Promise((resolve) => setTimeout(resolve, 0))
			await new Promise((resolve) => setTimeout(resolve, 0))
		})
	})
})

describe('PendingInvitationsSection, dark theme', () => {
	it('paints only dark colors', async () => {
		mockInvitationsData = invitationsFixture
		mockInvitationsInitialData = invitationsFixture
		mockOrgInvitationsData = orgInvitationsFixture
		mockOrgInvitationsInitialData = orgInvitationsFixture
		const renderer = await renderSection('dark')
		expect(lightOnlyColors(renderer.root)).toEqual([])
		expect(paintsDarkSurface(renderer.root)).toBe(true)
	})
})
