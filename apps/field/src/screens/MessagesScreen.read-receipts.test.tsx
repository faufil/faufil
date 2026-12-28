import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import TestRenderer, { act } from 'react-test-renderer'

import type { FieldOutboxApi } from '../hooks/useFieldOutbox'
import { MessagesScreen } from './MessagesScreen'

// Read receipts: scoped to the open tab, and sent only while
// the Messages tab is on screen with the app in the foreground. The screen stays
// mounted after its first visit, so a message received on the Map used to be marked read.
jest.setTimeout(30_000)

jest.mock('../hooks/useFieldSession', () => ({
	useFieldSession: () => ({
		session: { user: { id: 'user-me' } },
		source: 'live',
		isPending: false,
	}),
}))

let mockAppActive = true
jest.mock('../hooks/useAppStateActive', () => ({ useAppStateActive: () => mockAppActive }))

const mockMarkRead = jest.fn()
const outbox: FieldOutboxApi = {
	entries: [],
	enqueue: jest.fn(async () => true),
	cancel: jest.fn(async () => true),
	dismiss: jest.fn(async () => {}),
	retry: jest.fn(async () => {}),
	drain: jest.fn(async () => {}),
	submit: jest.fn(async () => ({ kind: 'sent' as const })),
	registerSending: jest.fn(async () => ({ accepted: true })),
	discardSending: jest.fn(async () => {}),
	retrySending: jest.fn(async () => {}),
}

interface MockMessage {
	id: string
	operationId: string
	targetType: 'operation' | 'organization' | 'team' | 'asset'
	targetOrganizationId: string | null
	targetTeamId: string | null
	targetAssetId: string | null
	authorId: string | null
	authorOrganizationId: string
	urgent: boolean
	replyToMessageId: string | null
	text: string
	createdAt: string
	authorName: string | null
	isDescending: boolean
}

function messageFixture(overrides: Partial<MockMessage> = {}): MockMessage {
	return {
		id: 'm-1',
		operationId: 'op-1',
		targetType: 'asset',
		targetOrganizationId: null,
		targetTeamId: null,
		targetAssetId: 'asset-mine',
		authorId: 'user-pc',
		authorOrganizationId: 'org-1',
		urgent: false,
		replyToMessageId: null,
		text: 'Message du PC',
		createdAt: '2026-08-17T10:00:00.000Z',
		authorName: 'Chef de salle',
		isDescending: true,
		...overrides,
	}
}

let mockMessages: Array<MockMessage> = []

// Only `mock`-prefixed outer bindings are reachable from inside jest.mock().
jest.mock('../lib/trpc', () => {
	function fakeQuery<T>(key: string, data: () => T) {
		return () => {
			const value = data()
			return { queryKey: [key], queryFn: () => Promise.resolve(value), initialData: value }
		}
	}
	return {
		useTRPC: () => ({
			operation: {
				get: { queryOptions: fakeQuery('operation', () => ({ fieldRepliesEnabled: true })) },
			},
			assignment: {
				myCurrent: {
					queryOptions: fakeQuery('assignment', () => ({
						assetId: 'asset-mine',
						assetName: 'Alpha 2',
						teamId: 'team-1',
						teamName: 'Équipe Nord',
					})),
				},
				listMyOrganizationRoster: { queryOptions: fakeQuery('roster', () => []) },
			},
			message: {
				list: {
					queryOptions: fakeQuery('messages', () => mockMessages),
					queryKey: (input: unknown) => ['messages', input],
				},
				markRead: {
					mutationOptions: (opts?: Record<string, unknown>) => ({
						mutationFn: (input: { messageId: string }) => {
							mockMarkRead(input)
							return Promise.resolve()
						},
						...opts,
					}),
				},
				threads: {
					queryOptions: fakeQuery('threads', () => []),
					queryKey: (input: unknown) => ['threads', input],
				},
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

beforeEach(() => {
	jest.clearAllMocks()
	mockAppActive = true
	mockMessages = []
	queryClient = new QueryClient({
		defaultOptions: { queries: { gcTime: 0, retry: false }, mutations: { gcTime: 0 } },
	})
})

afterEach(async () => {
	await act(() => {
		renderer?.unmount()
	})
	queryClient?.clear()
	renderer = null
})

function tree(isShown: boolean) {
	return createElement(
		I18nextProvider,
		{ i18n },
		createElement(
			QueryClientProvider,
			// biome-ignore lint/style/noNonNullAssertion: set in beforeEach.
			{ client: queryClient! },
			createElement(MessagesScreen, {
				operationId: 'op-1',
				outbox,
				lastReading: null,
				isPaused: false,
				isShown,
			}),
		),
	)
}

// react-query notifies its observers on a `setTimeout(0)`: wait one macrotask.
async function flush() {
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 0))
	})
}

async function render(isShown = true) {
	await act(async () => {
		renderer = TestRenderer.create(tree(isShown))
	})
	await flush()
	// biome-ignore lint/style/noNonNullAssertion: just created above.
	return renderer!
}

async function show(isShown: boolean) {
	await act(async () => {
		renderer?.update(tree(isShown))
	})
	await flush()
}

// A message arriving while the screen is mounted: `message.list` gets a new row.
async function receive(message: MockMessage) {
	mockMessages = [...mockMessages, message]
	await act(async () => {
		queryClient?.setQueryData(['messages'], mockMessages)
	})
	await flush()
}

async function selectTab(label: string) {
	const tab = renderer?.root.findByProps({ accessibilityLabel: label })
	await act(() => {
		tab?.props.onPress()
	})
	await flush()
}

describe('MessagesScreen — read receipts scoped to the open tab', () => {
	it('marks only the active tab’s non-self messages read', async () => {
		mockMessages = [
			messageFixture({ id: 'm-asset' }),
			messageFixture({ id: 'm-all', targetType: 'operation', targetAssetId: null }),
		]
		await render()
		expect(mockMarkRead).toHaveBeenCalledWith({ messageId: 'm-asset' })
		expect(mockMarkRead).not.toHaveBeenCalledWith({ messageId: 'm-all' })
	})

	it('marks the newly-opened tab’s messages once switched to, without re-marking the previous tab', async () => {
		mockMessages = [
			messageFixture({ id: 'm-asset' }),
			messageFixture({ id: 'm-all', targetType: 'operation', targetAssetId: null }),
		]
		await render()
		mockMarkRead.mockClear()
		await selectTab('Tous')
		expect(mockMarkRead).toHaveBeenCalledWith({ messageId: 'm-all' })
		expect(mockMarkRead).not.toHaveBeenCalledWith({ messageId: 'm-asset' })
	})

	it('never marks the caller’s own message as read', async () => {
		mockMessages = [messageFixture({ id: 'm-mine', authorId: 'user-me' })]
		await render()
		expect(mockMarkRead).not.toHaveBeenCalled()
	})
})

describe('MessagesScreen — read receipts only while someone can see the tab', () => {
	it('does not mark a message received after leaving for the Map', async () => {
		await render()
		await show(false)
		await receive(messageFixture({ id: 'm-new' }))
		expect(mockMarkRead).not.toHaveBeenCalled()
	})

	it('does not mark an urgent message received after leaving for the Map', async () => {
		await render()
		await show(false)
		await receive(messageFixture({ id: 'm-urgent', urgent: true }))
		expect(mockMarkRead).not.toHaveBeenCalled()
	})

	it('does not mark a message received with the app in the background on the Messages tab', async () => {
		await render()
		mockAppActive = false
		await show(true)
		await receive(messageFixture({ id: 'm-bg' }))
		expect(mockMarkRead).not.toHaveBeenCalled()

		mockAppActive = true
		await show(true)
		expect(mockMarkRead).toHaveBeenCalledWith({ messageId: 'm-bg' })
	})

	it('marks the message read on coming back to the Messages tab', async () => {
		await render()
		await show(false)
		await receive(messageFixture({ id: 'm-new' }))
		await show(true)
		expect(mockMarkRead).toHaveBeenCalledTimes(1)
		expect(mockMarkRead).toHaveBeenCalledWith({ messageId: 'm-new' })
	})

	it('leaves the other tabs’ messages unread on coming back', async () => {
		await render()
		await show(false)
		await receive(
			messageFixture({
				id: 'm-team',
				targetType: 'team',
				targetTeamId: 'team-1',
				targetAssetId: null,
			}),
		)
		await receive(messageFixture({ id: 'm-asset' }))
		await show(true)
		expect(mockMarkRead).toHaveBeenCalledWith({ messageId: 'm-asset' })
		expect(mockMarkRead).not.toHaveBeenCalledWith({ messageId: 'm-team' })
	})

	it('marks nothing on a first mount while another tab is shown', async () => {
		mockMessages = [messageFixture({ id: 'm-asset' })]
		await render(false)
		expect(mockMarkRead).not.toHaveBeenCalled()
	})
})
