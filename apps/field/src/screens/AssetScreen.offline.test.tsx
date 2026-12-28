import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { QueryLoadPlaceholder } from '../components/QueryLoadPlaceholder'
import type { FieldOutboxApi, SubmitOutcome } from '../hooks/useFieldOutbox'
import type { OutboxEntry } from '../lib/poi-outbox'
import { AssetScreen } from './AssetScreen'

// « Moi » with the server unreachable: the last Moyen it sent stays on screen and
// the status stays changeable; « Chargement impossible » only when nothing was ever received.
jest.setTimeout(30_000)

jest.mock('../components/ChangeAssetSheet', () => ({ ChangeAssetSheet: () => null }))
jest.mock('../components/DestinationSection', () => ({ DestinationSection: () => null }))
jest.mock('../components/TeamRoster', () => ({ TeamRoster: () => null }))
jest.mock('../components/RestoredCacheNotice', () => ({ RestoredCacheNotice: () => null }))
// The empty state's sections pull in the native location SDK just by being imported.
jest.mock('../components/DiagnosticsSection', () => ({ DiagnosticsSection: () => null }))
jest.mock('../components/AccountInfoCard', () => ({ AccountInfoCard: () => null }))
jest.mock('../components/NoAssetPrompts', () => ({ NoAssetMeCard: () => null }))

const mockOutboxSubmit = jest.fn(
	async (_entry: OutboxEntry): Promise<SubmitOutcome> => ({ kind: 'queued', accepted: true }),
)
const outbox: FieldOutboxApi = {
	entries: [],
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

// What the persisted cache restored at launch (`initialData`); every request fails.
let mockCachedAssignment: Record<string, unknown> | undefined
// How `assignment.myCurrent` fails: no answer at all, or the server refusing it.
let mockAssignmentFailure: unknown = new Error('Network request failed')
const assignmentFixture = {
	id: 'assignment-1',
	userId: 'user-1',
	assetId: 'asset-1',
	assetName: 'Ambulance 1',
	assetTypeName: 'Ambulance',
	assetTypeProfile: 'vehicle',
	assetTypeIcon: 'Ambulance',
	assetStatusId: 'status-avail',
	teamId: null,
	teamName: null,
}
const statusesFixture = [
	{ id: 'status-avail', label: 'Disponible', color: '#22c55e', code: 'available' },
	{ id: 'status-active', label: 'Actif', color: '#0f0', code: 'active' },
]

jest.mock('../lib/trpc', () => {
	const unreachable = () => Promise.reject(new Error('Network request failed'))
	function failing(key: string, cached?: () => unknown) {
		return () => {
			const initialData = cached?.()
			return {
				queryKey: [key],
				queryFn: unreachable,
				...(initialData === undefined ? {} : { initialData, initialDataUpdatedAt: 0 }),
			}
		}
	}
	return {
		useTRPC: () => ({
			assignment: {
				myCurrent: {
					queryOptions: () => ({
						...failing('assignment', () => mockCachedAssignment)(),
						queryFn: () => Promise.reject(mockAssignmentFailure),
					}),
				},
				listMyOrganizationRoster: { queryOptions: failing('roster'), queryKey: () => ['roster'] },
			},
			assetStatus: {
				list: {
					queryOptions: failing('statuses', () =>
						mockCachedAssignment ? statusesFixture : undefined,
					),
					queryKey: () => ['statuses'],
				},
			},
			operationMember: { myRole: { queryOptions: failing('myRole') } },
			poiAssignment: {
				myCurrent: { queryOptions: failing('destination') },
				myCurrentTargetAsset: { queryOptions: failing('target') },
				listRoutes: { queryOptions: failing('routes'), queryKey: () => ['routes'] },
			},
			operation: {
				get: { queryOptions: failing('operation') },
				enterWorkspace: { mutationOptions: () => ({ mutationFn: unreachable }) },
			},
		}),
	}
})

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

let renderer: TestRenderer.ReactTestRenderer | null = null
let queryClient: QueryClient | null = null
afterEach(async () => {
	await act(() => {
		renderer?.unmount()
	})
	queryClient?.clear()
	renderer = null
	mockOutboxSubmit.mockClear()
	mockAssignmentFailure = new Error('Network request failed')
})

async function renderOffline() {
	queryClient = new QueryClient({
		defaultOptions: { queries: { gcTime: 0, retry: false }, mutations: { retry: false } },
	})
	const client = queryClient
	await act(async () => {
		renderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n },
				createElement(
					QueryClientProvider,
					{ client },
					createElement(AssetScreen, {
						operationId: 'op-1',
						lastReading: null,
						onViewRoute: jest.fn(),
						onLocateAsset: jest.fn(),
						onLocatePoi: jest.fn(),
						outbox,
						onPauseNow: jest.fn(),
					}),
				),
			),
		)
	})
	// Let the refetches of the restored queries fail.
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 0))
	})
	if (!renderer) throw new Error('not rendered')
	return renderer as TestRenderer.ReactTestRenderer
}

describe('AssetScreen with the server unreachable', () => {
	it('shows the restored Moyen and queues a status change instead of « Chargement impossible »', async () => {
		mockCachedAssignment = assignmentFixture
		const root = (await renderOffline()).root

		expect(client().getQueryState(['assignment'])?.status).toBe('error')
		expect(root.findAllByType(QueryLoadPlaceholder)).toHaveLength(0)

		const change = root
			.findAllByType(TouchableOpacity)
			.find((node) => String(node.props.accessibilityLabel ?? '').endsWith('Changer'))
		await act(async () => change?.props.onPress())
		const active = root.findByProps({ accessibilityLabel: 'Actif' })
		await act(async () => active.props.onPress())

		expect(mockOutboxSubmit).toHaveBeenCalledWith(
			expect.objectContaining({ kind: 'asset-set-status', statusId: 'status-active' }),
		)
	})

	it('keeps the Moyen through a server error (5xx), the server failing rather than refusing', async () => {
		mockCachedAssignment = assignmentFixture
		mockAssignmentFailure = { message: 'Bad Gateway', data: { httpStatus: 502 } }
		const root = (await renderOffline()).root
		expect(root.findAllByType(QueryLoadPlaceholder)).toHaveLength(0)
	})

	it('drops the restored Moyen when the server refuses it (no longer a member)', async () => {
		mockCachedAssignment = assignmentFixture
		mockAssignmentFailure = { message: 'Forbidden', data: { code: 'FORBIDDEN', httpStatus: 403 } }
		const root = (await renderOffline()).root
		expect(root.findByType(QueryLoadPlaceholder).props.state).toBe('error')
	})

	it('keeps « Chargement impossible » when the phone never received its Moyen', async () => {
		mockCachedAssignment = undefined
		const root = (await renderOffline()).root

		const placeholder = root.findByType(QueryLoadPlaceholder)
		expect(placeholder.props.state).toBe('error')
	})
})

function client(): QueryClient {
	if (!queryClient) throw new Error('no query client')
	return queryClient
}
