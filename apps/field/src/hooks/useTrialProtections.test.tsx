import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Platform } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { TrialGuard } from '../lib/trial-guard-store'
import { type TrialProtections, useTrialProtections } from './useTrialProtections'

// What a trial Operation adds on the phone, read from the server or, offline, from the
// last value kept on the phone.
type Membership = { operation: { id: string }; role: string; trial?: boolean }
let mockMemberships: Membership[] | undefined
const pendingRejects: Array<(reason: unknown) => void> = []

jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		operationMember: {
			listMine: {
				queryOptions: () => ({
					queryKey: ['listMine'],
					queryFn: () =>
						mockMemberships === undefined
							? new Promise<never>((_resolve, reject) => {
									pendingRejects.push(reject)
								})
							: Promise.resolve(mockMemberships),
				}),
			},
		},
	}),
}))

const mockSetTrialIndicator = jest.fn(async (_on: boolean) => {})
jest.mock('../lib/location', () => ({
	locationProvider: { setTrialIndicator: (on: boolean) => mockSetTrialIndicator(on) },
}))

let mockPermission: 'granted' | 'denied' | 'not-determined' = 'denied'
jest.mock('../lib/notifications', () => ({
	getNotificationPermissionStatus: async () => mockPermission,
}))

let mockActiveOperationId: string | null = null
jest.mock('../lib/active-operation', () => ({
	loadActiveOperationId: async () => mockActiveOperationId,
}))

let mockAppActive = true
jest.mock('./useAppStateActive', () => ({ useAppStateActive: () => mockAppActive }))

const mockStore = new Map<string, TrialGuard>()
jest.mock('../lib/trial-guard-store', () => ({
	...jest.requireActual('../lib/trial-guard-store'),
	loadTrialGuard: async (operationId: string) => mockStore.get(operationId) ?? null,
	saveTrialGuard: async (operationId: string, patch: Partial<TrialGuard>) => {
		const current = mockStore.get(operationId) ?? {
			trial: false,
			sharesPosition: false,
			notificationsGatePassed: false,
		}
		mockStore.set(operationId, { ...current, ...patch })
	},
}))

const originalOS = Platform.OS
let latest: TrialProtections | null = null
let renderer: TestRenderer.ReactTestRenderer | null = null

function Probe({ operationId }: { operationId: string }) {
	latest = useTrialProtections(operationId)
	return null
}

const queryClient = () =>
	new QueryClient({ defaultOptions: { queries: { gcTime: 0, retry: false } } })

async function flush() {
	await act(async () => {
		for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setTimeout(resolve, 0))
	})
}

async function render(operationId = 'op-1') {
	const client = queryClient()
	await act(() => {
		renderer = TestRenderer.create(
			<QueryClientProvider client={client}>
				<Probe operationId={operationId} />
			</QueryClientProvider>,
		)
	})
	await flush()
	return {
		rerender: async (nextId: string) => {
			await act(() =>
				renderer?.update(
					<QueryClientProvider client={client}>
						<Probe operationId={nextId} />
					</QueryClientProvider>,
				),
			)
			await flush()
		},
	}
}

beforeEach(() => {
	Platform.OS = 'android'
	mockMemberships = [{ operation: { id: 'op-1' }, role: 'ACTEUR', trial: true }]
	mockPermission = 'denied'
	mockAppActive = true
	mockActiveOperationId = null
	mockStore.clear()
	mockSetTrialIndicator.mockClear()
	latest = null
})

afterEach(async () => {
	await act(() => renderer?.unmount())
	renderer = null
	for (const reject of pendingRejects.splice(0)) reject(new Error('teardown'))
	Platform.OS = originalOS
})

describe('useTrialProtections, Android', () => {
	it('notifications refusées : l’entrée attend, le suivi aussi', async () => {
		await render()
		expect(latest).toMatchObject({
			notificationsRequired: true,
			notificationsOff: false,
			holdTracking: true,
		})
	})

	it('autorisées au retour des réglages : on entre, et les couper ensuite donne un bandeau', async () => {
		await render()
		expect(latest?.notificationsRequired).toBe(true)

		mockPermission = 'granted'
		await act(async () => latest?.recheckNotifications())
		await flush()
		expect(latest).toMatchObject({ notificationsRequired: false, holdTracking: false })
		expect(mockStore.get('op-1')?.notificationsGatePassed).toBe(true)

		mockPermission = 'denied'
		await act(async () => latest?.recheckNotifications())
		await flush()
		expect(latest).toMatchObject({
			notificationsRequired: false,
			notificationsOff: true,
			holdTracking: false,
		})
	})

	it('le retour dans l’app relit l’autorisation', async () => {
		const { rerender } = await render()
		mockAppActive = false // parti dans les réglages
		await rerender('op-1')
		mockPermission = 'granted'
		mockAppActive = true
		await rerender('op-1')
		expect(latest).toMatchObject({ notificationsRequired: false, holdTracking: false })
	})

	it('l’entrée déjà passée, les notifications coupées : bandeau seulement, le suivi continue', async () => {
		mockStore.set('op-1', { trial: true, sharesPosition: true, notificationsGatePassed: true })
		await render()
		expect(latest).toMatchObject({
			notificationsRequired: false,
			notificationsOff: true,
			holdTracking: false,
		})
	})

	it('déjà suivi dans l’Opération avant cette version : bandeau seulement, pas d’écran', async () => {
		mockActiveOperationId = 'op-1'
		await render()
		expect(latest).toMatchObject({
			notificationsRequired: false,
			notificationsOff: true,
			holdTracking: false,
		})
	})

	it('un Observateur n’est jamais bloqué', async () => {
		mockMemberships = [{ operation: { id: 'op-1' }, role: 'OBSERVER', trial: true }]
		await render()
		expect(latest).toMatchObject({
			notificationsRequired: false,
			notificationsOff: false,
			holdTracking: false,
		})
	})

	it.each([
		['pas un essai', { trial: false }],
		['serveur plus ancien, sans `trial`', {}],
	])('%s : rien ne change', async (_label, extra) => {
		mockMemberships = [{ operation: { id: 'op-1' }, role: 'ACTEUR', ...extra }]
		await render()
		expect(latest).toMatchObject({
			notificationsRequired: false,
			notificationsOff: false,
			holdTracking: false,
		})
		expect(mockSetTrialIndicator).toHaveBeenLastCalledWith(false)
	})

	it('hors réseau, la dernière valeur connue de `trial` s’applique', async () => {
		mockMemberships = undefined
		mockStore.set('op-1', { trial: true, sharesPosition: true, notificationsGatePassed: false })
		await render()
		expect(latest?.notificationsRequired).toBe(true)
		expect(mockSetTrialIndicator).toHaveBeenLastCalledWith(true)
	})

	it('la réponse du serveur est gardée pour la prochaine fois', async () => {
		await render()
		expect(mockStore.get('op-1')).toMatchObject({ trial: true, sharesPosition: true })
	})
})

describe('useTrialProtections, iPhone', () => {
	beforeEach(() => {
		Platform.OS = 'ios'
	})

	it('à l’essai, le repère est demandé et rien ne bloque', async () => {
		await render()
		expect(mockSetTrialIndicator).toHaveBeenLastCalledWith(true)
		expect(latest).toMatchObject({ notificationsRequired: false, holdTracking: false })
	})

	it('changer pour une Opération qui n’est pas un essai retire le repère', async () => {
		mockMemberships = [
			{ operation: { id: 'op-1' }, role: 'ACTEUR', trial: true },
			{ operation: { id: 'op-2' }, role: 'ACTEUR', trial: false },
		]
		const { rerender } = await render('op-1')
		expect(mockSetTrialIndicator).toHaveBeenLastCalledWith(true)
		await rerender('op-2')
		expect(mockSetTrialIndicator).toHaveBeenLastCalledWith(false)
	})

	it('un Observateur ne partage pas sa position : pas de repère', async () => {
		mockMemberships = [{ operation: { id: 'op-1' }, role: 'OBSERVER', trial: true }]
		await render()
		expect(mockSetTrialIndicator).toHaveBeenLastCalledWith(false)
	})
})
