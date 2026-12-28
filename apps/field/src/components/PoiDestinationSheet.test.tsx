import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Text, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { FieldOutboxApi, SubmitOutcome } from '../hooks/useFieldOutbox'
import type { OutboxEntry } from '../lib/poi-outbox'
import { PoiDestinationSheet } from './PoiDestinationSheet'

// « Ajouter à la tournée » owns its own queries and is covered by its own test.
jest.mock('./PoiTourActions', () => ({ PoiTourActions: () => null }))

// Every action goes through the shared outbox; one fake stands in.
const mockOutboxSubmit = jest.fn(
	async (_entry: unknown): Promise<SubmitOutcome> => ({ kind: 'sent' }),
)
function makeOutbox(entries: OutboxEntry[] = []): FieldOutboxApi {
	return {
		entries,
		enqueue: jest.fn(async () => true),
		cancel: jest.fn(async () => true),
		dismiss: jest.fn(async () => {}),
		retry: jest.fn(async () => {}),
		drain: jest.fn(async () => {}),
		submit: mockOutboxSubmit,
		registerSending: jest.fn(async () => ({ accepted: true })),
		discardSending: jest.fn(async () => {}),
		retrySending: jest.fn(async () => {}),
	}
}

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

const POI = {
	id: 'poi-1',
	name: 'Poste de secours',
	icon: 'Cross' as const,
	color: '#dc2626',
	lat: 45.75,
	lon: 4.85,
	address: null as string | null,
	typeName: 'Poste de secours fixe',
	dangerous: false,
}

const NOW = new Date().toISOString()
const TRIP = { id: 'assignment-1', acknowledgedAt: NOW, arrivedAt: null }
const UNACKNOWLEDGED_TRIP = { id: 'assignment-1', acknowledgedAt: null, arrivedAt: null }
const CURRENT_TRIP = { poiName: 'Colis 1', status: 'En route · 1,2 km · 4 min' }

let activeRenderer: TestRenderer.ReactTestRenderer | null = null

// An unmounted-but-still-animating sheet fires after Jest tears the module down otherwise.
afterEach(async () => {
	if (activeRenderer) {
		await act(() => {
			activeRenderer?.unmount()
		})
	}
	activeRenderer = null
	mockOutboxSubmit.mockClear()
})

type SheetProps = {
	visible?: boolean
	poi: typeof POI | null
	assignment: { id: string; acknowledgedAt: string | null; arrivedAt: string | null } | null
	selfAssign: { assetId: string } | null
	canUnassign?: boolean
	canModify?: boolean
	currentTrip?: { poiName: string; status: string } | null
	onEdit?: () => void
	onDelete?: () => void
	onNavigate?: () => void
	onLocate?: () => void
	onClose?: () => void
	outboxEntries?: OutboxEntry[]
}

async function renderSheet(props: SheetProps) {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { gcTime: 0 }, mutations: { gcTime: 0 } },
	})

	function tree(p: SheetProps) {
		return createElement(
			I18nextProvider,
			{ i18n },
			createElement(
				QueryClientProvider,
				{ client: queryClient },
				createElement(PoiDestinationSheet, {
					visible: p.visible ?? true,
					operationId: 'op-1',
					poi: p.poi,
					selfReading: null,
					assignment: p.assignment,
					selfAssign: p.selfAssign,
					canUnassign: p.canUnassign ?? false,
					canModify: p.canModify ?? false,
					currentTrip: p.currentTrip ?? null,
					onEdit: p.onEdit ?? jest.fn(),
					onDelete: p.onDelete ?? jest.fn(),
					onNavigate: p.onNavigate,
					onLocate: p.onLocate,
					onClose: p.onClose ?? jest.fn(),
					outbox: makeOutbox(p.outboxEntries),
				}),
			),
		)
	}

	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(tree(props))
	})
	activeRenderer = renderer

	// Re-renders the same mounted sheet with new props, as the screens do.
	let currentProps = props
	async function update(next: Partial<SheetProps>) {
		currentProps = { ...currentProps, ...next }
		await act(() => {
			renderer.update(tree(currentProps))
		})
	}

	return { renderer, update }
}

function button(renderer: TestRenderer.ReactTestRenderer, label: string) {
	return renderer.root
		.findAllByType(TouchableOpacity)
		.find((el) => el.props.accessibilityLabel === label)
}

function texts(renderer: TestRenderer.ReactTestRenderer): string {
	return renderer.root
		.findAllByType(Text)
		.map((node) => node.props.children)
		.join(' | ')
}

async function press(renderer: TestRenderer.ReactTestRenderer, label: string) {
	const target = button(renderer, label)
	if (!target) throw new Error(`no button « ${label} »`)
	await act(async () => {
		target.props.onPress()
		await Promise.resolve()
	})
}

describe('PoiDestinationSheet header', () => {
	it('shows the address under the name when the POI has one', async () => {
		const { renderer } = await renderSheet({
			poi: { ...POI, address: '12 Rue de Rivoli, Paris, France' },
			assignment: null,
			selfAssign: null,
		})

		expect(texts(renderer)).toContain('Poste de secours fixe · 12 Rue de Rivoli, Paris, France')
	})

	it("renders no address text at all when it is null — the Type's name alone", async () => {
		const { renderer } = await renderSheet({ poi: POI, assignment: null, selfAssign: null })

		expect(texts(renderer)).toContain('Poste de secours fixe')
		expect(renderer.root.findAllByType(Text).some((el) => el.props.children === null)).toBe(false)
	})

	it("shows the trip's status line on the caller's own trip (planche 12)", async () => {
		const { renderer } = await renderSheet({
			poi: POI,
			assignment: TRIP,
			selfAssign: null,
			currentTrip: CURRENT_TRIP,
		})

		expect(texts(renderer)).toContain('En route · 1,2 km · 4 min')
	})

	it('says « Danger » on a dangerous POI (planche 23)', async () => {
		const { renderer } = await renderSheet({
			poi: { ...POI, dangerous: true },
			assignment: null,
			selfAssign: null,
		})

		expect(texts(renderer)).toContain('Danger')
	})

	it('closes from the close button', async () => {
		const onClose = jest.fn()
		const { renderer } = await renderSheet({
			poi: POI,
			assignment: null,
			selfAssign: null,
			onClose,
		})

		await press(renderer, 'Fermer')

		expect(onClose).toHaveBeenCalledTimes(1)
	})
})

describe('PoiDestinationSheet « Y aller »', () => {
	it('shows « Y aller » when selfAssign is set and the POI is not the trip', async () => {
		const { renderer } = await renderSheet({
			poi: POI,
			assignment: null,
			selfAssign: { assetId: 'asset-1' },
		})

		expect(button(renderer, 'Y aller')).toBeDefined()
		expect(texts(renderer)).not.toContain("M'assigner")
	})

	it('hides it when selfAssign is null (Observateur, or self-assignment off)', async () => {
		const { renderer } = await renderSheet({ poi: POI, assignment: null, selfAssign: null })

		expect(button(renderer, 'Y aller')).toBeUndefined()
	})

	it("hides it on the caller's own trip", async () => {
		const { renderer } = await renderSheet({
			poi: POI,
			assignment: TRIP,
			selfAssign: { assetId: 'asset-1' },
		})

		expect(button(renderer, 'Y aller')).toBeUndefined()
	})

	it('goes at once, with no confirmation, when no trip is in progress', async () => {
		const { renderer } = await renderSheet({
			poi: POI,
			assignment: null,
			selfAssign: { assetId: 'asset-1' },
		})

		await press(renderer, 'Y aller')

		expect(mockOutboxSubmit).toHaveBeenCalledWith(
			expect.objectContaining({
				kind: 'poi-self-assign',
				operationId: 'op-1',
				poiId: 'poi-1',
				assetId: 'asset-1',
			}),
		)
	})

	it('asks first during a trip, and changes nothing before the answer (planche 24)', async () => {
		const { renderer } = await renderSheet({
			poi: POI,
			assignment: null,
			selfAssign: { assetId: 'asset-1' },
			currentTrip: CURRENT_TRIP,
		})

		await press(renderer, 'Y aller')

		expect(mockOutboxSubmit).not.toHaveBeenCalled()
		expect(texts(renderer)).toContain('Abandonner Colis 1 ?')
		expect(texts(renderer)).toContain('Vous irez à Poste de secours.')

		await press(renderer, 'Continuer vers Colis 1')
		expect(mockOutboxSubmit).not.toHaveBeenCalled()
		expect(texts(renderer)).not.toContain('Abandonner Colis 1 ?')

		await press(renderer, 'Y aller')
		await press(renderer, 'Y aller')
		expect(mockOutboxSubmit).toHaveBeenCalledTimes(1)
		expect(mockOutboxSubmit).toHaveBeenCalledWith(
			expect.objectContaining({ kind: 'poi-self-assign', poiId: 'poi-1' }),
		)
	})
})

describe('PoiDestinationSheet trip sheet', () => {
	it('shows no « Je suis arrivé » before the trip is acknowledged (auto-ack)', async () => {
		const { renderer } = await renderSheet({
			poi: POI,
			assignment: UNACKNOWLEDGED_TRIP,
			selfAssign: null,
		})

		expect(button(renderer, 'Je suis arrivé')).toBeUndefined()
	})

	it('shows « Je suis arrivé » and « Naviguer » side by side once acknowledged', async () => {
		const onNavigate = jest.fn()
		const { renderer } = await renderSheet({
			poi: POI,
			assignment: TRIP,
			selfAssign: null,
			onNavigate,
		})

		expect(button(renderer, 'Je suis arrivé')).toBeDefined()
		await press(renderer, 'Naviguer')
		expect(onNavigate).toHaveBeenCalledTimes(1)
	})

	it('offers « Localiser » instead where there is no map to navigate on (« Moi » tab)', async () => {
		const onLocate = jest.fn()
		const { renderer } = await renderSheet({
			poi: POI,
			assignment: TRIP,
			selfAssign: null,
			onLocate,
		})

		expect(button(renderer, 'Naviguer')).toBeUndefined()
		await press(renderer, 'Localiser')
		expect(onLocate).toHaveBeenCalledTimes(1)
	})

	it('drops the trip buttons once arrived, the status line says so', async () => {
		const { renderer } = await renderSheet({
			poi: POI,
			assignment: { ...TRIP, arrivedAt: NOW },
			selfAssign: null,
			currentTrip: { poiName: POI.name, status: 'Arrivé · 10 m' },
			onNavigate: jest.fn(),
		})

		expect(texts(renderer)).toContain('Arrivé · 10 m')
		expect(button(renderer, 'Je suis arrivé')).toBeUndefined()
		expect(button(renderer, 'Naviguer')).toBeUndefined()
	})

	it('submits a poi-mark-arrived entry on « Je suis arrivé »', async () => {
		const { renderer } = await renderSheet({ poi: POI, assignment: TRIP, selfAssign: null })

		await press(renderer, 'Je suis arrivé')

		expect(mockOutboxSubmit).toHaveBeenCalledWith(
			expect.objectContaining({
				kind: 'poi-mark-arrived',
				operationId: 'op-1',
				poiAssignmentId: 'assignment-1',
			}),
		)
	})

	it('shows « Arrivée en attente d’envoi » while the arrival waits for the network (planche 15)', async () => {
		const { renderer } = await renderSheet({
			poi: POI,
			assignment: TRIP,
			selfAssign: null,
			canUnassign: true,
			outboxEntries: [
				{
					id: 'entry-1',
					kind: 'poi-mark-arrived',
					operationId: 'op-1',
					poiAssignmentId: 'assignment-1',
					createdAt: 0,
					status: 'pending',
					attempts: 0,
				},
			],
		})

		expect(texts(renderer)).toContain('Arrivée en attente d’envoi')
		expect(button(renderer, 'Je suis arrivé')).toBeUndefined()
		expect(button(renderer, 'Annuler le trajet')).toBeDefined()
	})
})

describe('PoiDestinationSheet « Annuler le trajet »', () => {
	it('is hidden without a trip, even if canUnassign is true', async () => {
		const { renderer } = await renderSheet({
			poi: POI,
			assignment: null,
			selfAssign: null,
			canUnassign: true,
		})

		expect(button(renderer, 'Annuler le trajet')).toBeUndefined()
	})

	it('is hidden when canUnassign is false (Observateur)', async () => {
		const { renderer } = await renderSheet({ poi: POI, assignment: TRIP, selfAssign: null })

		expect(button(renderer, 'Annuler le trajet')).toBeUndefined()
	})

	it('asks first (planche 13), then submits poi-unassign once confirmed', async () => {
		const { renderer } = await renderSheet({
			poi: POI,
			assignment: TRIP,
			selfAssign: null,
			canUnassign: true,
		})

		await press(renderer, 'Annuler le trajet')
		expect(mockOutboxSubmit).not.toHaveBeenCalled()
		expect(texts(renderer)).toContain('Annuler le trajet vers Poste de secours ?')
		expect(texts(renderer)).toContain('La coordination verra que vous n’y allez plus.')

		// The main view is gone, so this is the confirmation's own button.
		await press(renderer, 'Annuler le trajet')
		expect(mockOutboxSubmit).toHaveBeenCalledWith(
			expect.objectContaining({
				kind: 'poi-unassign',
				operationId: 'op-1',
				poiAssignmentId: 'assignment-1',
			}),
		)
	})

	it('goes back to the trip on « Continuer le trajet »', async () => {
		const { renderer } = await renderSheet({
			poi: POI,
			assignment: TRIP,
			selfAssign: null,
			canUnassign: true,
		})

		await press(renderer, 'Annuler le trajet')
		await press(renderer, 'Continuer le trajet')

		expect(mockOutboxSubmit).not.toHaveBeenCalled()
		expect(button(renderer, 'Je suis arrivé')).toBeDefined()
	})

	it('reopens on the plain view, never on a stale confirmation', async () => {
		const { renderer, update } = await renderSheet({
			poi: POI,
			assignment: TRIP,
			selfAssign: null,
			canUnassign: true,
		})

		await press(renderer, 'Annuler le trajet')
		await update({ visible: false })
		await update({ visible: true })

		expect(texts(renderer)).not.toContain('Annuler le trajet vers')
		expect(button(renderer, 'Je suis arrivé')).toBeDefined()
	})
})

describe('PoiDestinationSheet ⋯ menu', () => {
	it('has no ⋯ when the caller may not modify the POI', async () => {
		const { renderer } = await renderSheet({ poi: POI, assignment: null, selfAssign: null })

		expect(button(renderer, 'Modifier ou supprimer le POI')).toBeUndefined()
		expect(texts(renderer)).not.toContain('Modifier')
	})

	it('puts « Modifier » and « Supprimer » behind ⋯', async () => {
		const onEdit = jest.fn()
		const onDelete = jest.fn()
		const { renderer } = await renderSheet({
			poi: POI,
			assignment: null,
			selfAssign: null,
			canModify: true,
			onEdit,
			onDelete,
		})
		expect(texts(renderer)).not.toContain('Modifier')

		await press(renderer, 'Modifier ou supprimer le POI')
		const item = (label: string) =>
			renderer.root
				.findAllByType(TouchableOpacity)
				.find((el) => el.findAllByType(Text).some((text) => text.props.children === label))
		await act(async () => item('Modifier')?.props.onPress())
		expect(onEdit).toHaveBeenCalledTimes(1)
		// Picking an item closes the menu.
		expect(item('Supprimer')).toBeUndefined()

		await press(renderer, 'Modifier ou supprimer le POI')
		await act(async () => item('Supprimer')?.props.onPress())
		expect(onDelete).toHaveBeenCalledTimes(1)
	})
})

// `accepted: false` is a refusal at the door (outbox full), not a queued send.
describe('PoiDestinationSheet outbox full', () => {
	const FULL = 'File d’attente pleine : non mis en attente'

	it('says the arrival was refused, not queued', async () => {
		mockOutboxSubmit.mockImplementationOnce(async () => ({ kind: 'queued', accepted: false }))
		const { renderer } = await renderSheet({ poi: POI, assignment: TRIP, selfAssign: null })

		await press(renderer, 'Je suis arrivé')

		const feedback = renderer.root.findAllByType(Text).find((el) => el.props.children === FULL)
		expect(feedback?.props.accessibilityLiveRegion).toBe('polite')
		expect(texts(renderer)).not.toContain('Sera envoyé au retour du réseau')
	})

	it('says it for « Y aller »', async () => {
		mockOutboxSubmit.mockImplementationOnce(async () => ({ kind: 'queued', accepted: false }))
		const { renderer } = await renderSheet({
			poi: POI,
			assignment: null,
			selfAssign: { assetId: 'asset-1' },
		})

		await press(renderer, 'Y aller')

		expect(texts(renderer)).toContain(FULL)
	})

	it('says it for « Annuler le trajet »', async () => {
		mockOutboxSubmit.mockImplementationOnce(async () => ({ kind: 'queued', accepted: false }))
		const { renderer } = await renderSheet({
			poi: POI,
			assignment: TRIP,
			selfAssign: null,
			canUnassign: true,
		})

		await press(renderer, 'Annuler le trajet')
		await press(renderer, 'Annuler le trajet')

		expect(texts(renderer)).toContain(FULL)
	})
})

// A button shows it is working while its own submit is in flight.
describe('PoiDestinationSheet in-flight feedback', () => {
	it.each([
		['Je suis arrivé', { assignment: TRIP, selfAssign: null }],
		['Y aller', { assignment: null, selfAssign: { assetId: 'asset-1' } }],
	] as const)('shows a spinner on « %s » while it is sent', async (label, props) => {
		let resolveSubmit!: (outcome: SubmitOutcome) => void
		mockOutboxSubmit.mockReturnValueOnce(
			new Promise((resolve) => {
				resolveSubmit = resolve
			}),
		)
		const { renderer } = await renderSheet({ poi: POI, ...props })

		await act(async () => {
			button(renderer, label)?.props.onPress()
		})

		expect(button(renderer, label)?.props.accessibilityState).toEqual({
			disabled: true,
			busy: true,
		})
		expect(texts(renderer)).not.toContain(label)

		await act(async () => resolveSubmit({ kind: 'sent' }))
	})
})
