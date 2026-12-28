import { uploadFiles } from '@dr.pogodin/react-native-fs'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import TestRenderer, { act } from 'react-test-renderer'

// Imported first: its own AsyncStorage mock must register before the store requires it.
import { clearMockAsyncStorage } from '../lib/async-storage-fake.test-helpers'

jest.mock('../lib/outbox-send', () => ({ sendOutboxEntry: jest.fn(async () => undefined) }))
// Online throughout, no transition ever fires: the case of a server unreachable
// while the phone believes it has coverage.
jest.mock('../lib/connectivity', () => ({
	readConnectivity: () => Promise.resolve({ online: true }),
	onConnectivityChange: () => () => {},
}))
// Stable references, or every render recreates `drain` (see useFieldOutbox.test.tsx).
jest.mock('../lib/trpc', () => {
	const trpc = { message: { list: { queryKey: (input: unknown) => ['message.list', input] } } }
	const trpcClient = {}
	return { useTRPC: () => trpc, useTRPCClient: () => trpcClient }
})
jest.mock('../lib/server-profile', () => {
	const value = { profile: { apiUrl: 'https://api.test', requestOrigin: 'https://app.test' } }
	return { useServerProfile: () => value }
})

import type { MessageSendEntry } from '../lib/poi-outbox'
import { resetPoiOutboxState } from '../lib/poi-outbox-store'
import { type FieldOutboxApi, useFieldOutbox } from './useFieldOutbox'

const mockUploadFiles = uploadFiles as jest.Mock
const fs = jest.requireMock('@dr.pogodin/react-native-fs') as { exists: jest.Mock }

let hookResult: FieldOutboxApi
let renderer: TestRenderer.ReactTestRenderer | null = null

function Probe() {
	hookResult = useFieldOutbox()
	return null
}

const photoMessage: MessageSendEntry = {
	id: 'm1',
	kind: 'message-send',
	operationId: 'op',
	targetType: 'asset',
	targetAssetId: 'asset',
	text: '',
	createdAt: 1,
	status: 'pending',
	attempts: 0,
	attachments: [{ id: 'f1', fileName: 'f1.jpg', mimeType: 'image/jpeg', name: 'f1.jpg', size: 10 }],
}

beforeEach(() => {
	jest.useFakeTimers()
	resetPoiOutboxState()
	clearMockAsyncStorage()
	fs.exists.mockResolvedValue(true)
	// No answer at all: the network never reached the server.
	mockUploadFiles.mockReset()
	mockUploadFiles.mockImplementation(() => ({
		jobId: 1,
		promise: Promise.reject(new Error('Network request failed')),
	}))
})

afterEach(async () => {
	await act(async () => {
		renderer?.unmount()
	})
	renderer = null
	jest.useRealTimers()
})

describe('useFieldOutbox — the attachment lane keeps its own backoff', () => {
	it('the second retry waits longer than the first while the ordered loop stays empty', async () => {
		await act(async () => {
			renderer = TestRenderer.create(
				<QueryClientProvider client={new QueryClient()}>
					<Probe />
				</QueryClientProvider>,
			)
		})
		await act(async () => {
			await hookResult.enqueue(photoMessage)
		})
		expect(mockUploadFiles).toHaveBeenCalledTimes(1)

		await act(async () => {
			await jest.advanceTimersByTimeAsync(5_000)
		})
		expect(mockUploadFiles).toHaveBeenCalledTimes(2)

		// The ordered loop emptied its own queue on every pass: the lane's delay still doubled.
		await act(async () => {
			await jest.advanceTimersByTimeAsync(5_000)
		})
		expect(mockUploadFiles).toHaveBeenCalledTimes(2)

		await act(async () => {
			await jest.advanceTimersByTimeAsync(5_000)
		})
		expect(mockUploadFiles).toHaveBeenCalledTimes(3)
	})
})
