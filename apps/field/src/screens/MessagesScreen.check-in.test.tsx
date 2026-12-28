import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import TestRenderer, { act } from 'react-test-renderer'

import { TextInput } from '../components/Text'
import type { SoloOutingApi } from '../hooks/soloOutingTypes'
import type { FieldOutboxApi } from '../hooks/useFieldOutbox'
import { formatClockTime } from '../lib/format-clock-time'
import { quietSoloApi } from '../test-utils/solo-outing-api'
import { MessagesScreen } from './MessagesScreen'

// The open keyboard hides the tab bar and the Sortie en solo card with it. A Check-in
// due while typing shows on one line above the field, and answering it keeps the draft.
jest.setTimeout(30_000)

let mockKeyboardOpen = true
jest.mock('react-native-keyboard-controller', () => ({
	...jest.requireActual('react-native-keyboard-controller/jest'),
	useKeyboardState: (select: (state: { isVisible: boolean; height: number }) => unknown) =>
		select({ isVisible: mockKeyboardOpen, height: mockKeyboardOpen ? 300 : 0 }),
}))
jest.mock('../hooks/useFieldSession', () => ({
	useFieldSession: () => ({
		session: { user: { id: 'user-me' } },
		source: 'live',
		isPending: false,
	}),
}))
jest.mock('../hooks/useAppStateActive', () => ({ useAppStateActive: () => true }))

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
						teamId: null,
						teamName: null,
					})),
				},
				listMyOrganizationRoster: { queryOptions: fakeQuery('roster', () => []) },
			},
			message: {
				list: { queryOptions: fakeQuery('messages', () => []), queryKey: () => ['messages'] },
				markRead: { mutationOptions: () => ({ mutationFn: () => Promise.resolve() }) },
				threads: { queryOptions: fakeQuery('threads', () => []), queryKey: () => ['threads'] },
			},
		}),
	}
})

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

const at = (minutes: number) => new Date(Date.now() + minutes * 60_000)
const deadline = at(4)

function makeSolo(overrides: Partial<SoloOutingApi> = {}): SoloOutingApi {
	return {
		...quietSoloApi(),
		enabled: true,
		defaults: { checkInIntervalMinutes: 60, graceMinutes: 5 },
		outing: {
			id: 'outing',
			plannedEndAt: at(240),
			checkInIntervalMinutes: 60,
			graceMinutes: 5,
			nextCheckInDueAt: at(-1),
			noNetworkUntil: null,
			lastCheckInAt: null,
		},
		nextReminderAt: at(-1),
		nextReminderKind: 'check-in',
		alarmAt: deadline,
		overdue: true,
		start: jest.fn(async () => true),
		checkIn: jest.fn(async () => undefined),
		announceNoNetwork: jest.fn(async () => true),
		end: jest.fn(async () => undefined),
		...overrides,
	}
}

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

let renderer: TestRenderer.ReactTestRenderer | null = null
let queryClient: QueryClient | null = null
beforeEach(() => {
	mockKeyboardOpen = true
	queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: 0, retry: false } } })
})
afterEach(async () => {
	await act(() => {
		renderer?.unmount()
	})
	queryClient?.clear()
	renderer = null
})

function tree(solo: SoloOutingApi) {
	const client = queryClient as QueryClient
	const screen = createElement(MessagesScreen, {
		operationId: 'op-1',
		outbox,
		lastReading: null,
		isPaused: false,
		isShown: true,
		solo,
	})
	return createElement(
		I18nextProvider,
		{ i18n },
		createElement(QueryClientProvider, { client }, screen),
	)
}

async function render(solo: SoloOutingApi) {
	await act(async () => {
		renderer = TestRenderer.create(tree(solo))
	})
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 0))
	})
	return renderer as TestRenderer.ReactTestRenderer
}

const rows = () =>
	(renderer?.root.findAllByProps({ testID: 'solo-check-in-composer-row' }) ?? []).filter(
		(node) => typeof node.type === 'string',
	)
const field = () => renderer?.root.findByType(TextInput)
const flatText = (node: TestRenderer.ReactTestInstance): string =>
	node.children.map((child) => (typeof child === 'string' ? child : flatText(child))).join('')

describe('MessagesScreen: a Check-in due while typing', () => {
	it('answers above the field and keeps the draft and the field itself', async () => {
		const solo = makeSolo()
		await render(solo)
		const input = field()
		await act(async () => input?.props.onChangeText('Arrivés au col'))

		expect(rows()).toHaveLength(1)
		expect(flatText(rows()[0] as TestRenderer.ReactTestInstance)).toContain(
			`Tout va bien ? · Répondre avant ${formatClockTime(deadline, 'fr')}`,
		)
		const answer = renderer?.root.findByProps({ testID: 'solo-check-in-composer' })
		await act(async () => answer?.props.onPress())
		expect(solo.checkIn).toHaveBeenCalledTimes(1)

		// Answered: the hook reports nothing due any more.
		await act(async () => renderer?.update(tree(makeSolo({ overdue: false }))))
		expect(rows()).toHaveLength(0)
		expect(field()).toBe(input)
		expect(field()?.props.value).toBe('Arrivés au col')
	})

	it('asks the planned end with the card answers, Terminer and Continuer, and keeps the draft', async () => {
		const solo = makeSolo({ nextReminderKind: 'end' })
		await render(solo)
		const input = field()
		await act(async () => input?.props.onChangeText('Presque au refuge'))

		expect(rows()).toHaveLength(1)
		expect(flatText(rows()[0] as TestRenderer.ReactTestInstance)).toContain('Sortie terminée ?')
		expect(renderer?.root.findAllByProps({ testID: 'solo-check-in-composer' })).toHaveLength(0)

		const end = renderer?.root.findByProps({ testID: 'solo-end-now-composer' })
		await act(async () => end?.props.onPress())
		expect(solo.end).toHaveBeenCalledTimes(1)
		const keepGoing = renderer?.root.findByProps({ testID: 'solo-continue-composer' })
		await act(async () => keepGoing?.props.onPress())
		expect(solo.checkIn).toHaveBeenCalledTimes(1)

		expect(field()).toBe(input)
		expect(field()?.props.value).toBe('Presque au refuge')
	})

	it('stays out of the way while the keyboard is closed: the card above the tabs shows it', async () => {
		mockKeyboardOpen = false
		await render(makeSolo())
		expect(rows()).toHaveLength(0)
	})

	it('shows nothing before the Check-in is due', async () => {
		await render(makeSolo({ overdue: false, nextReminderAt: at(30), alarmAt: at(35) }))
		expect(rows()).toHaveLength(0)
	})
})
