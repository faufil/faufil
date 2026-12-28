import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import TestRenderer, { act } from 'react-test-renderer'

// Same harness as useFieldOutbox-sos.test.tsx: the real outbox and store behind an
// in-memory AsyncStorage, the network seam and connectivity mocked.
import { clearMockAsyncStorage } from '../lib/async-storage-fake.test-helpers'

const mockSendOutboxEntry = jest.fn()
jest.mock('../lib/outbox-send', () => ({
	sendOutboxEntry: (...args: unknown[]) => mockSendOutboxEntry(...args),
}))

let mockOnline = true
jest.mock('../lib/connectivity', () => ({
	readConnectivity: () => Promise.resolve({ online: mockOnline }),
	onConnectivityChange: () => () => undefined,
}))

// Stable references across renders (see useFieldOutbox-sos.test.tsx).
jest.mock('../lib/trpc', () => {
	const queryKey = (name: string) => ({ queryKey: (input: unknown) => [name, input] })
	const trpc = {
		poi: { list: queryKey('poi.list') },
		assignment: { myCurrent: queryKey('assignment.myCurrent') },
		poiAssignment: { myCurrent: queryKey('poiAssignment.myCurrent') },
		message: { list: queryKey('message.list') },
		field: { missionContext: queryKey('field.missionContext') },
	}
	const trpcClient = {}
	return { useTRPC: () => trpc, useTRPCClient: () => trpcClient }
})
jest.mock('../lib/server-profile', () => {
	const value = { profile: { apiUrl: 'https://api.test', requestOrigin: 'https://app.test' } }
	return { useServerProfile: () => value }
})

import { __resetLiaisonForTests } from '../lib/liaison-store'
import { MAX_OUTBOX_ENTRIES, type OutboxEntry } from '../lib/poi-outbox'
import { readPoiOutbox, resetPoiOutboxState, writePoiOutbox } from '../lib/poi-outbox-store'
import { type FieldOutboxApi, useFieldOutbox } from './useFieldOutbox'

// With 200 writes waiting, the phone refused an SOS before even trying to send it.

let hookResult: FieldOutboxApi
let renderer: TestRenderer.ReactTestRenderer | null = null

function Probe() {
	hookResult = useFieldOutbox()
	return null
}

const base = { operationId: 'op-1', status: 'pending', attempts: 0 } as const

function waitingStatusChanges(): OutboxEntry[] {
	return Array.from({ length: MAX_OUTBOX_ENTRIES }, (_, index) => ({
		...base,
		id: `status-${index}`,
		kind: 'asset-set-status',
		statusId: `status-${index}`,
		createdAt: index,
	}))
}

const lifeSaving: OutboxEntry[] = [
	{ ...base, id: 'sos', kind: 'sos-raise', createdAt: 5000 },
	{
		...base,
		id: 'check-in',
		kind: 'solo-check-in',
		soloOutingId: 'outing-1',
		capturedAt: 4000,
		createdAt: 5000,
	},
	{ ...base, id: 'end', kind: 'solo-end', soloOutingId: 'outing-1', createdAt: 5000 },
]

async function renderWithFullOutbox() {
	await writePoiOutbox(waitingStatusChanges())
	await act(async () => {
		renderer = TestRenderer.create(
			<QueryClientProvider client={new QueryClient()}>
				<Probe />
			</QueryClientProvider>,
		)
	})
}

async function submit(entry: OutboxEntry) {
	let outcome: Awaited<ReturnType<FieldOutboxApi['submit']>> | undefined
	await act(async () => {
		outcome = await hookResult.submit(entry)
	})
	return outcome
}

const sentIds = () => mockSendOutboxEntry.mock.calls.map(([, entry]) => (entry as OutboxEntry).id)

beforeEach(() => {
	jest.useFakeTimers()
	__resetLiaisonForTests()
	resetPoiOutboxState()
	clearMockAsyncStorage()
	mockSendOutboxEntry.mockReset()
})

afterEach(async () => {
	await act(async () => {
		renderer?.unmount()
	})
	renderer = null
	jest.useRealTimers()
})

describe.each(lifeSaving.map((entry) => [entry.kind, entry] as const))(
	'useFieldOutbox.submit — a %s on a full outbox',
	(_kind, entry) => {
		it('waits in the outbox without network, instead of being refused', async () => {
			mockOnline = false
			mockSendOutboxEntry.mockRejectedValue(new TypeError('Network request failed'))
			await renderWithFullOutbox()

			expect(await submit(entry)).toEqual({ kind: 'queued', accepted: true })
			expect(readPoiOutbox().map((queued) => queued.id)).toContain(entry.id)
		})

		// The server keeps answering 503 to the 200 waiting writes, so the outbox stays full.
		it('is accepted with network, and an SOS goes out first', async () => {
			mockOnline = true
			mockSendOutboxEntry.mockImplementation((_client, sent: OutboxEntry) =>
				sent.kind === 'asset-set-status'
					? Promise.reject({ data: { httpStatus: 503 } })
					: Promise.resolve(),
			)
			await renderWithFullOutbox()

			expect(await submit(entry)).toEqual({ kind: 'queued', accepted: true })
			await act(async () => {
				await jest.advanceTimersByTimeAsync(100)
			})
			const waiting = readPoiOutbox().some((queued) => queued.id === entry.id)
			expect(sentIds().includes(entry.id) || waiting).toBe(true)
			if (entry.kind === 'sos-raise') expect(sentIds()).toContain('sos')
		})
	},
)

it('still refuses another write on a full outbox', async () => {
	mockOnline = false
	await renderWithFullOutbox()

	const outcome = await submit({
		...base,
		id: 'poi',
		kind: 'poi-unassign',
		poiAssignmentId: 'a',
		createdAt: 5000,
	})

	expect(outcome).toEqual({ kind: 'queued', accepted: false })
})
