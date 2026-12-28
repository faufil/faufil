import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { AppState } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import {
	notificationKeySeenBefore,
	resetShownNotificationKeysForTests,
} from '../lib/notifications/shown-notification-keys'
import type { MainTabParamList } from '../navigation'
import { useMessageNotifications } from './useMessageNotifications'

const mockEnsureChannel = jest.fn(() => Promise.resolve())
const mockDisplayNotification = jest.fn(
	(_t: string, _b: string, _critical?: boolean, _id?: string) => Promise.resolve(),
)

// The family and the badge, read by the urgent test; the rest reads the old shape.
const mockShown: Array<{ family: string; badge?: unknown }> = []
jest.mock('../lib/notifications', () => ({
	ensureFamilyNotificationChannels: () => mockEnsureChannel(),
	displayFamilyNotification: (n: {
		id?: string
		title: string
		body: string
		family: string
		badge?: unknown
	}) => {
		mockShown.push({ family: n.family, badge: n.badge })
		return mockDisplayNotification(n.title, n.body, n.family === 'urgent', n.id)
	},
}))

jest.mock('./useFieldSession', () => ({
	useFieldSession: () => ({
		session: { user: { id: 'user-me' } },
		source: 'live',
		isPending: false,
	}),
}))

// A single merged fixture (`message.list({ kind: 'mine' })`) now
// backs both the field's card and its notifications, replacing the former
// two-query (`broadcast.list` + Team-scoped `message.list`) fixture.
// `isDescending` gates the notification itself (a field
// reply, ascending, never alerts another device); every fixture below defaults
// its intent through an explicit `isDescending` rather than relying on a
// default value, since it's the exact axis this hook now branches on.
let mockMessages: Array<{
	id: string
	text: string
	authorId: string
	authorName: string | null
	isDescending: boolean
	urgent?: boolean
}> = []

// Same hoisting constraint as this app's other trpc mocks (MapScreen.test.tsx).
// `queryFn` reads `data()` live so `refetchQueries` in the "new message" test
// below observes a later mutation of `mockMessages`, like a real 15s poll.
// Tab suppression only applies with the app on screen.
Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true })
jest.mock('../lib/trpc', () => {
	function fakeQuery<T>(key: string, data: () => T) {
		return (_input?: unknown, _opts?: unknown) => {
			return { queryKey: [key], queryFn: () => Promise.resolve(data()), initialData: data() }
		}
	}
	return {
		useTRPC: () => ({
			message: {
				list: {
					queryOptions: fakeQuery('messages', () =>
						mockMessages.map((m) => ({ urgent: false, ...m })),
					),
				},
			},
		}),
	}
})

async function renderProbe(operationId: string, activeTab: keyof MainTabParamList = 'Map') {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { gcTime: 0 }, mutations: { gcTime: 0 } },
	})
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			createElement(
				QueryClientProvider,
				{ client: queryClient },
				createElement(Probe, { operationId, activeTab }),
			),
		)
	})
	return { renderer, queryClient }
}

let probeRenderCount = 0

function Probe({
	operationId,
	activeTab,
}: {
	operationId: string
	activeTab: keyof MainTabParamList
}) {
	probeRenderCount++
	useMessageNotifications({ operationId, activeTab })
	return null
}

beforeEach(() => {
	resetShownNotificationKeysForTests()
	jest.clearAllMocks()
	mockMessages = []
	probeRenderCount = 0
})

describe('useMessageNotifications (one merged source)', () => {
	// Permission is no longer requested here (three concurrent hooks each asking
	// on their own mount was the "rafale" the ticket fixes); the channel creation stays.
	it('ensures the notification channel once mounted', async () => {
		await renderProbe('op-1')

		expect(mockEnsureChannel).toHaveBeenCalledTimes(1)
	})

	it('does not notify for messages that already existed on the first poll (cold-start baseline)', async () => {
		mockMessages = [
			{ id: 'm1', text: 'Existing', authorId: 'other', authorName: 'PC', isDescending: true },
		]
		await renderProbe('op-1')

		expect(mockDisplayNotification).not.toHaveBeenCalled()
	})

	it('notifies for a new message appearing after the baseline', async () => {
		const { queryClient } = await renderProbe('op-1')

		mockMessages = [
			{
				id: 'm1',
				text: 'Renfort en route',
				authorId: 'other',
				authorName: 'PC',
				isDescending: true,
			},
		]
		await act(async () => {
			await queryClient.refetchQueries({ queryKey: ['messages'] })
			// React Query's own notifyManager batches the observer update via a
			// macrotask — a plain awaited microtask isn't enough to guarantee the
			// resulting re-render/effect has actually run yet.
			await new Promise((resolve) => setTimeout(resolve, 0))
		})

		expect(mockDisplayNotification).toHaveBeenCalledWith(
			'PC',
			'Renfort en route',
			false,
			'message-m1',
		)
	})

	// An urgent Message from the coordination rings through silent mode: it goes out
	// on the critical channel. An ordinary one stays ordinary. Its title says « Urgent : ».
	it('sends an urgent message as critical, an ordinary one not', async () => {
		const { queryClient } = await renderProbe('op-1')

		mockMessages = [
			{
				id: 'm1',
				text: 'Évacuez',
				authorId: 'other',
				authorName: 'PC',
				isDescending: true,
				urgent: true,
			},
			{
				id: 'm2',
				text: 'Pause à midi',
				authorId: 'other',
				authorName: 'PC',
				isDescending: true,
				urgent: false,
			},
		]
		await act(async () => {
			await queryClient.refetchQueries({ queryKey: ['messages'] })
			await new Promise((resolve) => setTimeout(resolve, 0))
		})

		// No i18n instance here: `t` answers with the key.
		expect(mockDisplayNotification).toHaveBeenCalledWith(
			'field.notifications.urgentMessageTitle',
			'Évacuez',
			true,
			'message-m1',
		)
		expect(mockDisplayNotification).toHaveBeenCalledWith('PC', 'Pause à midi', false, 'message-m2')
		// Urgent, then a Message with its author's initials.
		expect(mockShown.slice(-2)).toEqual([
			{ family: 'urgent', badge: expect.any(Object) },
			{ family: 'message', badge: { authorName: 'PC' } },
		])
	})

	// The push got there first: the poll that lands afterwards stays quiet.
	it('does not ring again for a message the push already rang for', async () => {
		const { queryClient } = await renderProbe('op-1')
		notificationKeySeenBefore('message-m1')

		mockMessages = [
			{ id: 'm1', text: 'Évacuez', authorId: 'other', authorName: 'PC', isDescending: true },
		]
		await act(async () => {
			await queryClient.refetchQueries({ queryKey: ['messages'] })
			await new Promise((resolve) => setTimeout(resolve, 0))
		})

		expect(mockDisplayNotification).not.toHaveBeenCalled()
	})

	it("does not notify for the caller's own message", async () => {
		mockMessages = [
			{ id: 'm1', text: 'hi', authorId: 'user-me', authorName: 'Moi', isDescending: false },
		]
		await renderProbe('op-1')

		expect(mockDisplayNotification).not.toHaveBeenCalled()
	})

	it('does not notify for a new message while the Messages tab is already active', async () => {
		const { queryClient } = await renderProbe('op-1', 'Messages')

		mockMessages = [
			{
				id: 'm1',
				text: 'Renfort en route',
				authorId: 'other',
				authorName: 'PC',
				isDescending: true,
			},
		]
		await act(async () => {
			await queryClient.refetchQueries({ queryKey: ['messages'] })
			await new Promise((resolve) => setTimeout(resolve, 0))
		})

		expect(mockDisplayNotification).not.toHaveBeenCalled()
	})

	it('still notifies for a new message while a different tab (e.g. Map) is active', async () => {
		const { queryClient } = await renderProbe('op-1', 'Map')

		mockMessages = [
			{
				id: 'm1',
				text: 'Renfort en route',
				authorId: 'other',
				authorName: 'PC',
				isDescending: true,
			},
		]
		await act(async () => {
			await queryClient.refetchQueries({ queryKey: ['messages'] })
			await new Promise((resolve) => setTimeout(resolve, 0))
		})

		expect(mockDisplayNotification).toHaveBeenCalledWith(
			'PC',
			'Renfort en route',
			false,
			'message-m1',
		)
	})

	it('reflects the active tab at fire time, not the tab active when the poll started', async () => {
		const queryClient = new QueryClient({
			defaultOptions: { queries: { gcTime: 0 }, mutations: { gcTime: 0 } },
		})
		let renderer!: TestRenderer.ReactTestRenderer
		await act(async () => {
			renderer = TestRenderer.create(
				createElement(
					QueryClientProvider,
					{ client: queryClient },
					createElement(Probe, { operationId: 'op-1', activeTab: 'Messages' }),
				),
			)
		})

		// User navigates away from Messages before the next poll lands.
		await act(async () => {
			renderer.update(
				createElement(
					QueryClientProvider,
					{ client: queryClient },
					createElement(Probe, { operationId: 'op-1', activeTab: 'Map' }),
				),
			)
		})

		mockMessages = [
			{
				id: 'm1',
				text: 'Renfort en route',
				authorId: 'other',
				authorName: 'PC',
				isDescending: true,
			},
		]
		await act(async () => {
			await queryClient.refetchQueries({ queryKey: ['messages'] })
			await new Promise((resolve) => setTimeout(resolve, 0))
		})

		expect(mockDisplayNotification).toHaveBeenCalledWith(
			'PC',
			'Renfort en route',
			false,
			'message-m1',
		)
	})

	// /Sentry FIELD-2 — this poll keeps ticking in the background
	// (`refetchIntervalInBackground: true`, the deliberate exception documented in the
	// hook), which is only safe because an unchanged response never re-renders the
	// component reading it: structural sharing keeps `data`'s reference stable, and this
	// hook only ever destructures `data`.
	it('does not re-render its consumer when a background poll resolves with unchanged data', async () => {
		mockMessages = [
			{ id: 'm1', text: 'Existing', authorId: 'other', authorName: 'PC', isDescending: true },
		]
		const { queryClient } = await renderProbe('op-1')
		const rendersAfterMount = probeRenderCount

		await act(async () => {
			await queryClient.refetchQueries({ queryKey: ['messages'] })
			await new Promise((resolve) => setTimeout(resolve, 0))
		})

		expect(probeRenderCount).toBe(rendersAfterMount)
		expect(mockDisplayNotification).not.toHaveBeenCalled()
	})

	it('falls back to a translated label when the author account has been deleted', async () => {
		const { queryClient } = await renderProbe('op-1')

		mockMessages = [
			{ id: 'm1', text: 'hi', authorId: 'other', authorName: null, isDescending: true },
		]
		await act(async () => {
			await queryClient.refetchQueries({ queryKey: ['messages'] })
			await new Promise((resolve) => setTimeout(resolve, 0))
		})

		expect(mockDisplayNotification).toHaveBeenCalledWith(
			expect.any(String),
			'hi',
			false,
			'message-m1',
		)
	})

	// A field reply can now reach an audience wide enough
	// (`operation`/`team`) that another device also sees it in this same merged
	// fil, but it must never alert that device: on 12 Moyens a collective "reçu"
	// would fire 132 notifications. The message still stays visible in the flow
	// (`messages` itself is untouched) — only the alert is suppressed.
	it("does not notify for another crew member's ascending message, even from a different tab", async () => {
		const { queryClient } = await renderProbe('op-1', 'Map')

		mockMessages = [
			{
				id: 'm1',
				text: 'Bien reçu',
				authorId: 'other',
				authorName: 'Alpha 2',
				isDescending: false,
			},
		]
		await act(async () => {
			await queryClient.refetchQueries({ queryKey: ['messages'] })
			await new Promise((resolve) => setTimeout(resolve, 0))
		})

		expect(mockDisplayNotification).not.toHaveBeenCalled()
	})
})
