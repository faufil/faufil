import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { I18nextProvider } from 'react-i18next'
import { Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { ColorScheme } from '../theme'
import { withScheme } from '../theme/dark-render.test-harness'

// Shared by the AlertsScreen tests. Importing it first installs the mocks.
export const mockAcknowledge = jest.fn()
export const mockLift = jest.fn()
export const mockState: { fromPush: unknown; ringer: unknown } = { fromPush: null, ringer: null }
jest.mock('../lib/trpc', () => {
	const trpc = {
		alert: {
			forLogEntry: {
				queryOptions: (input: unknown) => ({
					queryKey: ['alert.forLogEntry', input],
					queryFn: async () => mockState.fromPush,
				}),
			},
			listForResponder: { queryKey: (input: unknown) => ['alert.listForResponder', input] },
			acknowledge: {
				mutationOptions: (options: Record<string, unknown>) => ({
					...options,
					mutationFn: (input: unknown) => mockAcknowledge(input),
				}),
			},
			lift: {
				mutationOptions: (options: Record<string, unknown>) => ({
					...options,
					mutationFn: (input: unknown) => mockLift(input),
				}),
			},
		},
	}
	return { useTRPC: () => trpc }
})
jest.mock('../hooks/useFieldSession', () => ({
	useFieldSession: () => ({ session: { user: { id: 'me' } }, source: 'live', isPending: false }),
}))
jest.mock('../hooks/useAlertRinger', () => ({ useAlertRinger: () => mockState.ringer }))

import { AlertsScreen } from './AlertsScreen'

export const OP = '11111111-1111-4111-8111-111111111111'
export const NOW = new Date()
export const PARIS = { lat: 48.8566, lon: 2.3522 }

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

export function makeAlert(overrides: Record<string, unknown> = {}) {
	return {
		id: 'a1',
		operationId: OP,
		assetId: 'asset-1',
		userId: 'u1',
		cause: 'sos',
		state: 'open',
		openedAt: new Date(NOW.getTime() - 5 * 60_000),
		acknowledgedAt: null,
		acknowledgedBy: null,
		closedAt: null,
		closedBy: null,
		closeReason: null,
		escalatedAt: null,
		lastLat: 48.8566,
		lastLon: 2.3685,
		lastCapturedAt: new Date(NOW.getTime() - 2 * 60_000),
		lastBatteryLevel: 41,
		soloOutingId: null,
		assetName: 'Alpha 1',
		userName: 'Camille',
		acknowledgedByName: null,
		...overrides,
	} as never
}

type RenderProps = Partial<Omit<Parameters<typeof AlertsScreen>[0], 'responder'>> & {
	alerts?: unknown[]
	loading?: boolean
	failed?: boolean
	updatedAt?: Date | null
}

export async function render(
	{
		alerts = [makeAlert()],
		loading = false,
		failed = false,
		updatedAt = null,
		...props
	}: RenderProps = {},
	scheme?: ColorScheme,
) {
	const onLocate = jest.fn()
	const onLogEntryOpened = jest.fn()
	const client = new QueryClient({
		defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { gcTime: 0 } },
	})
	const tree = (list: unknown[], focused = true, later: RenderProps = {}) =>
		withScheme(
			scheme,
			<QueryClientProvider client={client}>
				<I18nextProvider i18n={i18n}>
					<AlertsScreen
						operationId={OP}
						operationName="Veille du massif"
						responder={{
							alerts: list as never,
							isLoading: loading,
							isError: failed,
							updatedAt,
						}}
						liaisonLost={false}
						me={PARIS}
						openLogEntryId={null}
						onLogEntryOpened={onLogEntryOpened}
						onLocate={onLocate}
						{...{ ...props, focused, ...later }}
					/>
				</I18nextProvider>
			</QueryClientProvider>,
		)
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(tree(alerts))
	})
	// The list refreshing under an open screen; `focused` false: on another tab.
	const rerender = async (list: unknown[], focused = true, later: RenderProps = {}) => {
		await act(async () => {
			renderer.update(tree(list, focused, later))
		})
	}
	return { renderer, onLocate, onLogEntryOpened, rerender }
}

export function texts(renderer: TestRenderer.ReactTestRenderer): string {
	return renderer.root
		.findAllByType(Text)
		.map((node) => [node.props.children].flat().join(''))
		.join(' | ')
}

export const shown = (renderer: TestRenderer.ReactTestRenderer, testID: string) =>
	renderer.root.findAllByProps({ testID }).length > 0

export async function press(renderer: TestRenderer.ReactTestRenderer, testID: string) {
	await act(async () => {
		renderer.root.findByProps({ testID }).props.onPress()
	})
}

beforeEach(() => {
	mockAcknowledge.mockReset()
	mockLift.mockReset()
	mockState.fromPush = null
	mockState.ringer = { kind: 'rings' }
})
