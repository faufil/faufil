// « Dernier envoi » survives a relaunch: the hook reads the stored send back for
// its own Operation, and keeps it apart from a send accepted since launch, which alone
// turns the badge green.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

import { usePositionTracking } from './usePositionTracking'

const mockLocationProvider = {
	requestPermission: jest.fn().mockResolvedValue('granted'),
	getPermissionState: jest.fn().mockResolvedValue('granted'),
	start: jest.fn().mockReturnValue(() => {}),
	getCurrentLocation: jest.fn(),
	updateSyncConfig: jest.fn().mockResolvedValue(undefined),
	onReportAccepted: jest.fn().mockReturnValue(() => {}),
	pauseAcquisition: jest.fn(),
	resumeAcquisition: jest.fn().mockResolvedValue(undefined),
}
jest.mock('../lib/location', () => ({
	get locationProvider() {
		return mockLocationProvider
	},
}))
jest.mock('./useFieldSession', () => ({
	useFieldSession: () => ({ session: { session: { token: 'session-token' } } }),
}))
jest.mock('../lib/server-profile', () => ({
	useServerProfile: () => ({ profile: { apiUrl: 'https://api.navis.test' } }),
}))
jest.mock('./useAppStateActive', () => ({ useAppStateActive: () => false }))
jest.mock('../lib/active-operation', () => ({
	persistActiveOperationId: jest.fn().mockResolvedValue(undefined),
	persistActiveOperationName: jest.fn().mockResolvedValue(undefined),
}))

// The stored send, per Operation, resolved when the test says so.
let mockStored: Record<string, Date> = {}
let mockSeenThisLaunch: Record<string, Date> = {}
let releaseRead: () => void = () => {}
let mockReadIsSlow = false
jest.mock('../lib/last-report', () => ({
	loadLastReportedAt: (operationId: string) => {
		const value = mockStored[operationId] ?? null
		if (!mockReadIsSlow) return Promise.resolve(value)
		return new Promise<Date | null>((resolve) => {
			releaseRead = () => resolve(value)
		})
	},
	lastReportAcceptedThisLaunch: (operationId: string) => mockSeenThisLaunch[operationId] ?? null,
}))

const STORED = new Date('2026-12-22T08:00:00Z')
const LIVE = new Date('2026-12-22T09:00:00Z')

let hookResult: ReturnType<typeof usePositionTracking>
function Probe({ operationId }: { operationId: string | null }) {
	hookResult = usePositionTracking(operationId)
	return null
}

const queryClient = new QueryClient()
function tree(operationId: string | null) {
	return createElement(
		QueryClientProvider,
		{ client: queryClient },
		createElement(Probe, { operationId }),
	)
}

async function flush() {
	await act(async () => {
		await Promise.resolve()
		await Promise.resolve()
	})
}

async function renderProbe(operationId: string | null) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(tree(operationId))
	})
	await flush()
	return renderer
}

function emitReportAccepted(at: Date) {
	const listener = mockLocationProvider.onReportAccepted.mock.calls.at(-1)?.[0] as (
		at: Date,
	) => void
	listener(at)
}

beforeEach(() => {
	mockStored = {}
	mockSeenThisLaunch = {}
	mockReadIsSlow = false
	mockLocationProvider.onReportAccepted.mockClear()
})

describe('usePositionTracking last send after a relaunch', () => {
	it('reads the stored send back for its Operation, without counting it as sent since launch', async () => {
		mockStored = { 'op-1': STORED }
		await renderProbe('op-1')
		expect(hookResult.lastReportedAt).toEqual(STORED)
		expect(hookResult.hasSentSinceLaunch).toBe(false)
	})

	it('knows no send when none is stored for its Operation', async () => {
		mockStored = { 'op-2': STORED }
		await renderProbe('op-1')
		expect(hookResult.lastReportedAt).toBeNull()
		expect(hookResult.hasSentSinceLaunch).toBe(false)
	})

	it('turns to sent since launch on the first accepted send', async () => {
		mockStored = { 'op-1': STORED }
		await renderProbe('op-1')
		await act(async () => emitReportAccepted(LIVE))
		expect(hookResult.lastReportedAt).toEqual(LIVE)
		expect(hookResult.hasSentSinceLaunch).toBe(true)
	})

	it('keeps a send accepted during a slow storage read over the value read', async () => {
		mockStored = { 'op-1': STORED }
		mockReadIsSlow = true
		await renderProbe('op-1')
		await act(async () => emitReportAccepted(LIVE))
		releaseRead()
		await flush()
		expect(hookResult.lastReportedAt).toEqual(LIVE)
		expect(hookResult.hasSentSinceLaunch).toBe(true)
	})

	it('reads nothing while no Operation is known, then reads for the one that arrives', async () => {
		mockStored = { 'op-1': STORED }
		const renderer = await renderProbe(null)
		expect(hookResult.lastReportedAt).toBeNull()
		await act(async () => renderer.update(tree('op-1')))
		await flush()
		expect(hookResult.lastReportedAt).toEqual(STORED)
	})

	it('counts a send this process saw before the hook knew its Operation', async () => {
		mockSeenThisLaunch = { 'op-1': LIVE }
		const renderer = await renderProbe(null)
		await act(async () => renderer.update(tree('op-1')))
		await flush()
		expect(hookResult.lastReportedAt).toEqual(LIVE)
		expect(hookResult.hasSentSinceLaunch).toBe(true)
	})
})
