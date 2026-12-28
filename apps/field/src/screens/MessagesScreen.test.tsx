import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { FlatList, Text, TextInput, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { FieldOutboxApi, SubmitOutcome } from '../hooks/useFieldOutbox'
import type { LocationReading } from '../lib/location/types'
import type { MessageSendEntry, OutboxEntry } from '../lib/poi-outbox'
import { type ColorScheme, themeColors } from '../theme'
import { lightOnlyColors, paintsDarkSurface, withScheme } from '../theme/dark-render.test-harness'
import { MessagesScreen } from './MessagesScreen'

// Three fixed channels (Coordinateur/Mon équipe/Tous), the open tab is the
// compose target. This file replaces the older MessagesScreen.test.tsx (single
// merged fil, no tabs) wholesale.
jest.setTimeout(30_000)

jest.mock('../hooks/useFieldSession', () => ({
	useFieldSession: () => ({
		session: { user: { id: 'user-me' } },
		source: 'live',
		isPending: false,
	}),
}))

const mockMarkRead = jest.fn()
const mockOutboxSubmit = jest.fn(
	async (_entry: OutboxEntry): Promise<SubmitOutcome> => ({ kind: 'sent' }),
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
	authorAssetId?: string | null
	isDescending: boolean
}

function messageFixture(overrides: Partial<MockMessage> = {}): MockMessage {
	return {
		id: 'm-1',
		operationId: 'op-1',
		targetType: 'operation',
		targetOrganizationId: null,
		targetTeamId: null,
		targetAssetId: null,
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

interface MockThread {
	targetType: 'operation' | 'organization' | 'team' | 'asset'
	targetOrganizationId: string | null
	targetTeamId: string | null
	targetAssetId: string | null
	label: string
	lastMessage: MockMessage | null
	unreadCount: number
}

function threadFixture(overrides: Partial<MockThread> = {}): MockThread {
	return {
		targetType: 'operation',
		targetOrganizationId: null,
		targetTeamId: null,
		targetAssetId: null,
		label: 'operation',
		lastMessage: null,
		unreadCount: 0,
		...overrides,
	}
}

let mockOperation: { fieldRepliesEnabled: boolean } = { fieldRepliesEnabled: true }
let mockAssignment: {
	assetId: string
	assetName: string
	teamId: string | null
	teamName: string | null
} | null = {
	assetId: 'asset-mine',
	assetName: 'Alpha 2',
	teamId: 'team-1',
	teamName: 'Équipe Nord',
}
let mockMessages: Array<MockMessage> = []
let mockThreads: Array<MockThread> = []
let mockRoster: Array<{ assetId: string; assetName: string }> = []
// `true` (the offline-cold-start describe below) makes `message.list` genuinely
// `pending` instead of the ever-present `initialData` every other test relies on, same
// precedent as OperationPickerScreen's own `mockListMineInitialData` toggle.
let mockMessagesGenuinelyPending = false

// Same hoisting constraint as this app's other trpc mocks — only
// `mock`-prefixed outer bindings are reachable from inside jest.mock().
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
				get: {
					queryOptions: fakeQuery('operation', () => mockOperation),
				},
			},
			assignment: {
				myCurrent: {
					queryOptions: fakeQuery('assignment', () => mockAssignment),
				},
				listMyOrganizationRoster: {
					queryOptions: fakeQuery('roster', () => mockRoster),
				},
			},
			message: {
				list: {
					queryOptions: () => ({
						queryKey: ['messages'],
						queryFn: () => Promise.resolve(mockMessages),
						initialData: mockMessagesGenuinelyPending ? undefined : mockMessages,
					}),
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
					queryOptions: fakeQuery('threads', () => mockThreads),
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

beforeEach(() => {
	jest.clearAllMocks()
	mockOperation = { fieldRepliesEnabled: true }
	mockAssignment = {
		assetId: 'asset-mine',
		assetName: 'Alpha 2',
		teamId: 'team-1',
		teamName: 'Équipe Nord',
	}
	mockMessages = []
	mockThreads = []
	mockRoster = []
	mockMessagesGenuinelyPending = false
	outbox.entries = []
})

let activeRenderer: TestRenderer.ReactTestRenderer | null = null
let activeQueryClient: QueryClient | null = null

afterEach(async () => {
	if (activeRenderer) {
		await act(() => {
			activeRenderer?.unmount()
		})
	}
	activeQueryClient?.clear()
	activeRenderer = null
	activeQueryClient = null
})

async function renderMessagesScreen(
	overrides: {
		lastReading?: LocationReading | null
		isPaused?: boolean
		scheme?: ColorScheme
	} = {},
) {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { gcTime: 0, retry: false }, mutations: { gcTime: 0 } },
	})
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			withScheme(
				overrides.scheme,
				createElement(
					I18nextProvider,
					{ i18n },
					createElement(
						QueryClientProvider,
						{ client: queryClient },
						createElement(MessagesScreen, {
							operationId: 'op-1',
							outbox,
							lastReading: overrides.lastReading ?? null,
							isPaused: overrides.isPaused ?? false,
							isShown: true,
						}),
					),
				),
			),
		)
	})
	activeRenderer = renderer
	activeQueryClient = queryClient
	return { renderer, queryClient }
}

function textsOf(renderer: TestRenderer.ReactTestRenderer): Array<unknown> {
	return renderer.root.findAllByType(Text).map((node) => node.props.children)
}

function submittedMessage(n = 0): MessageSendEntry {
	return mockOutboxSubmit.mock.calls[n][0] as MessageSendEntry
}

async function selectTab(renderer: TestRenderer.ReactTestRenderer, label: string) {
	const tab = renderer.root.findByProps({ accessibilityLabel: label })
	await act(() => {
		tab.props.onPress()
	})
}

describe('MessagesScreen — three tabs', () => {
	it('shows all three tabs when the Moyen carries a Team', async () => {
		const { renderer } = await renderMessagesScreen()
		expect(textsOf(renderer)).toEqual(
			expect.arrayContaining(['Coordinateur', 'Mon équipe', 'Tous']),
		)
	})

	it('drops "Mon équipe" when the Moyen has no Team', async () => {
		mockAssignment = { assetId: 'asset-mine', assetName: 'Alpha 2', teamId: null, teamName: null }
		const { renderer } = await renderMessagesScreen()
		const texts = textsOf(renderer)
		expect(texts).toContain('Coordinateur')
		expect(texts).not.toContain('Mon équipe')
	})

	it('shows only "Tous" without an active Assignment', async () => {
		mockAssignment = null
		const { renderer } = await renderMessagesScreen()
		const texts = textsOf(renderer)
		expect(texts).toContain('Tous')
		expect(texts).not.toContain('Coordinateur')
		expect(texts).not.toContain('Mon équipe')
	})

	it('defaults to the "Coordinateur" tab, showing its own subtitle', async () => {
		const { renderer } = await renderMessagesScreen()
		expect(textsOf(renderer)).toContain('Fil de Alpha 2, visible du Coordinateur')
	})

	it('switching to "Mon équipe" shows its subtitle with the real Team name', async () => {
		const { renderer } = await renderMessagesScreen()
		await selectTab(renderer, 'Mon équipe')
		expect(textsOf(renderer)).toContain('Équipe Nord, et le Coordinateur')
	})

	it('switching to "Tous" shows the fixed subtitle', async () => {
		const { renderer } = await renderMessagesScreen()
		await selectTab(renderer, 'Tous')
		expect(textsOf(renderer)).toContain('Toute l’Opération')
	})
})

describe('MessagesScreen — each tab shows only its own messages', () => {
	it('shows an "asset" message on "Coordinateur" only', async () => {
		mockMessages = [
			messageFixture({
				id: 'm-asset',
				targetType: 'asset',
				targetAssetId: 'asset-mine',
				text: 'Message pour le Moyen',
			}),
		]
		const { renderer } = await renderMessagesScreen()
		expect(textsOf(renderer)).toContain('Message pour le Moyen')
		await selectTab(renderer, 'Tous')
		expect(textsOf(renderer)).not.toContain('Message pour le Moyen')
	})

	it('shows a "team" message on "Mon équipe" only', async () => {
		mockMessages = [
			messageFixture({
				id: 'm-team',
				targetType: 'team',
				targetTeamId: 'team-1',
				text: 'Message pour l’Équipe',
			}),
		]
		const { renderer } = await renderMessagesScreen()
		expect(textsOf(renderer)).not.toContain('Message pour l’Équipe')
		await selectTab(renderer, 'Mon équipe')
		expect(textsOf(renderer)).toContain('Message pour l’Équipe')
	})

	it('shows an "operation" message on "Tous" only', async () => {
		mockMessages = [messageFixture({ id: 'm-all', targetType: 'operation', text: 'Repli général' })]
		const { renderer } = await renderMessagesScreen()
		expect(textsOf(renderer)).not.toContain('Repli général')
		await selectTab(renderer, 'Tous')
		expect(textsOf(renderer)).toContain('Repli général')
	})

	it('folds an "organization" message into "Tous", with its Organization name as a pill', async () => {
		mockThreads = [threadFixture({ targetType: 'organization', label: 'Secours du Val' })]
		mockMessages = [
			messageFixture({
				id: 'm-org',
				targetType: 'organization',
				targetOrganizationId: 'org-1',
				text: 'Message Organisation',
			}),
		]
		const { renderer } = await renderMessagesScreen()
		await selectTab(renderer, 'Tous')
		const texts = textsOf(renderer)
		expect(texts).toContain('Message Organisation')
		expect(texts).toContain('Secours du Val')
	})
})

describe('MessagesScreen — composing writes to the open tab', () => {
	it('sends to the reader’s own Moyen from the default "Coordinateur" tab', async () => {
		const { renderer } = await renderMessagesScreen()
		const input = renderer.root.findByProps({ placeholder: 'Message au Coordinateur' })
		await act(() => {
			input.props.onChangeText('Position tenue')
		})
		const sendButton = renderer.root.findByProps({ accessibilityLabel: 'Envoyer' })
		await act(async () => {
			await sendButton.props.onPress()
		})
		expect(mockOutboxSubmit).toHaveBeenCalledWith(
			expect.objectContaining({
				kind: 'message-send',
				operationId: 'op-1',
				targetType: 'asset',
				targetAssetId: 'asset-mine',
				text: 'Position tenue',
			}),
		)
	})

	it('sends to the Team from the "Mon équipe" tab', async () => {
		const { renderer } = await renderMessagesScreen()
		await selectTab(renderer, 'Mon équipe')
		const input = renderer.root.findByProps({ placeholder: 'Message à mon équipe' })
		await act(() => {
			input.props.onChangeText('En route ensemble')
		})
		const sendButton = renderer.root.findByProps({ accessibilityLabel: 'Envoyer' })
		await act(async () => {
			await sendButton.props.onPress()
		})
		expect(mockOutboxSubmit).toHaveBeenCalledWith(
			expect.objectContaining({ kind: 'message-send', targetType: 'team', targetTeamId: 'team-1' }),
		)
	})

	it('sends to the whole Operation from the "Tous" tab', async () => {
		const { renderer } = await renderMessagesScreen()
		await selectTab(renderer, 'Tous')
		const input = renderer.root.findByProps({ placeholder: 'Message à tous' })
		await act(() => {
			input.props.onChangeText('Bien reçu partout')
		})
		const sendButton = renderer.root.findByProps({ accessibilityLabel: 'Envoyer' })
		await act(async () => {
			await sendButton.props.onPress()
		})
		expect(mockOutboxSubmit).toHaveBeenCalledWith(
			expect.objectContaining({ kind: 'message-send', targetType: 'operation' }),
		)
		expect(submittedMessage().targetAssetId).toBeUndefined()
	})

	// The older citation-widened-audience mechanism
	// is gone: replying never changes the target, regardless of the quoted message's
	// own audience.
	it('replying to a PC message targeted at "Tous" still sends to the open tab, not the quoted target', async () => {
		mockMessages = [
			messageFixture({
				id: 'm-all',
				targetType: 'operation',
				authorId: 'user-pc',
				isDescending: true,
				text: 'Repli général',
			}),
		]
		const { renderer } = await renderMessagesScreen()
		await selectTab(renderer, 'Tous')
		const replyButton = renderer.root.findByProps({ accessibilityLabel: 'Répondre' })
		await act(() => {
			replyButton.props.onPress()
		})
		// Still on "Tous" here, so this particular send is a coincidental match on
		// target — switch to "Coordinateur" without clearing the citation to prove it.
		await selectTab(renderer, 'Coordinateur')
		const input = renderer.root.findByProps({ placeholder: 'Message au Coordinateur' })
		await act(() => {
			input.props.onChangeText('Bien reçu')
		})
		const sendButton = renderer.root.findByProps({ accessibilityLabel: 'Envoyer' })
		await act(async () => {
			await sendButton.props.onPress()
		})
		expect(mockOutboxSubmit).toHaveBeenCalledWith(
			expect.objectContaining({
				kind: 'message-send',
				targetType: 'asset',
				targetAssetId: 'asset-mine',
				replyToMessageId: 'm-all',
			}),
		)
	})
})

describe('MessagesScreen — position attached at compose time', () => {
	const cachedReading: LocationReading = {
		lat: 44.1,
		lon: 5.2,
		accuracy: 8,
		heading: null,
		speed: null,
		batteryLevel: 72,
		capturedAt: new Date('2026-08-25T10:04:00.000Z'),
	}

	async function typeAndSend(renderer: TestRenderer.ReactTestRenderer, text: string) {
		const input = renderer.root.findByProps({ placeholder: 'Message au Coordinateur' })
		await act(() => {
			input.props.onChangeText(text)
		})
		const sendButton = renderer.root.findByProps({ accessibilityLabel: 'Envoyer' })
		await act(async () => {
			await sendButton.props.onPress()
		})
	}

	it('attaches the cached reading’s lat/lon and its own capturedAt as epoch ms', async () => {
		const { renderer } = await renderMessagesScreen({ lastReading: cachedReading })
		await typeAndSend(renderer, 'Arrivé sur zone')
		expect(submittedMessage()).toMatchObject({
			lat: 44.1,
			lon: 5.2,
			capturedAt: cachedReading.capturedAt.getTime(),
		})
	})

	it('attaches no position at all when no cached reading exists yet', async () => {
		const { renderer } = await renderMessagesScreen({ lastReading: null })
		await typeAndSend(renderer, 'Sans position')
		const sent = submittedMessage()
		expect(sent.lat).toBeUndefined()
	})

	it('announces the Pause silence and does not attach a position, even with a cached reading', async () => {
		const { renderer } = await renderMessagesScreen({ lastReading: cachedReading, isPaused: true })
		expect(textsOf(renderer)).toContain('En Pause, ce message partira sans position.')
		await typeAndSend(renderer, 'Je reviens dans dix minutes')
		expect(submittedMessage().lat).toBeUndefined()
	})
})

describe('MessagesScreen — locked without an active Assignment', () => {
	// The notice and its « Choisir un Moyen » button: NoAssetPrompts.test.tsx.
	it('locks the composer with its written reason', async () => {
		mockAssignment = null
		const { renderer } = await renderMessagesScreen()
		expect(textsOf(renderer)).toContain('Aucun Moyen affecté.')
		expect(renderer.root.findAllByType(TextInput)).toHaveLength(0)
	})

	it('still shows "Tous" messages while locked — reading is unaffected', async () => {
		mockAssignment = null
		mockMessages = [messageFixture({ targetType: 'operation', text: 'Consigne générale' })]
		const { renderer } = await renderMessagesScreen()
		expect(textsOf(renderer)).toContain('Consigne générale')
	})
})

describe('MessagesScreen — locked when fieldRepliesEnabled is off', () => {
	it('locks the composer with a distinct reason from the "no Moyen" case', async () => {
		mockOperation = { fieldRepliesEnabled: false }
		const { renderer } = await renderMessagesScreen()
		expect(textsOf(renderer)).not.toContain('Aucun Moyen affecté.')
		expect(renderer.root.findAllByType(TextInput)).toHaveLength(0)
	})
})

describe('MessagesScreen — unread dot per tab', () => {
	it('shows an unread dot on a tab whose thread has unread messages', async () => {
		mockThreads = [
			threadFixture({
				targetType: 'team',
				targetTeamId: 'team-1',
				unreadCount: 2,
				label: 'Équipe Nord',
			}),
			threadFixture({ targetType: 'asset', targetAssetId: 'asset-mine', unreadCount: 0 }),
		]
		const { renderer } = await renderMessagesScreen()
		const teamTab = renderer.root.findByProps({ accessibilityLabel: 'Mon équipe' })
		const assetTab = renderer.root.findByProps({ accessibilityLabel: 'Coordinateur' })
		const operationTab = renderer.root.findByProps({ accessibilityLabel: 'Tous' })
		expect(teamTab.findAllByProps({ accessibilityLabel: 'Non lu' }).length).toBeGreaterThan(0)
		expect(assetTab.findAllByProps({ accessibilityLabel: 'Non lu' })).toHaveLength(0)
		expect(operationTab.findAllByProps({ accessibilityLabel: 'Non lu' })).toHaveLength(0)
	})
})

describe('MessagesScreen — bubbles are rounded, no left filet, grouped by sender', () => {
	function flattenedBubbleStyle(renderer: TestRenderer.ReactTestRenderer, messageId: string) {
		const node = renderer.root.findByProps({ testID: `message-card-${messageId}` })
		return Array.isArray(node.props.style)
			? Object.assign({}, ...node.props.style)
			: node.props.style
	}

	// The mockup's own bubble radius (16px), not the design system's `2xl`
	// (18px) — see MessageBubbleGroup's own `BUBBLE_RADIUS` comment.
	it('gives every bubble a 16px radius and no left border', async () => {
		mockMessages = [messageFixture({ id: 'm-1', targetType: 'operation' })]
		const { renderer } = await renderMessagesScreen()
		await selectTab(renderer, 'Tous')
		const style = flattenedBubbleStyle(renderer, 'm-1')
		expect(style.borderRadius).toBe(16)
		expect(style.borderLeftWidth).toBeUndefined()
	})

	it('gives a sent and a received bubble distinct backgrounds, in the same tab', async () => {
		mockMessages = [
			messageFixture({ id: 'm-received', targetType: 'operation', authorId: 'user-pc' }),
			messageFixture({
				id: 'm-sent',
				targetType: 'operation',
				authorId: 'user-me',
				authorName: 'Moi',
				isDescending: false,
			}),
		]
		const { renderer } = await renderMessagesScreen()
		await selectTab(renderer, 'Tous')
		const received = flattenedBubbleStyle(renderer, 'm-received')
		const sent = flattenedBubbleStyle(renderer, 'm-sent')
		expect(sent.backgroundColor).not.toBe(received.backgroundColor)
		expect(sent.backgroundColor).toBe(themeColors.light.selfBubble)
	})

	// Signed by name: « Claire Vernet · Coordinateur », « Rose Amblard · Guet Pas de Bret ».
	it('signs two Coordination authors in turn as two groups, then a peer with their Moyen', async () => {
		mockRoster = [{ assetId: 'asset-guet', assetName: 'Guet Pas de Bret' }]
		mockMessages = [
			messageFixture({ id: 'c-1', authorId: 'u-claire', authorName: 'Claire Vernet' }),
			messageFixture({
				id: 'c-2',
				authorId: 'u-paul',
				authorName: 'Paul Roux',
				createdAt: '2026-08-17T10:01:00.000Z',
			}),
			messageFixture({
				id: 'p-1',
				authorId: 'u-rose',
				authorName: 'Rose Amblard',
				authorAssetId: 'asset-guet',
				isDescending: false,
				createdAt: '2026-08-17T10:02:00.000Z',
			}),
		]
		const { renderer } = await renderMessagesScreen()
		await selectTab(renderer, 'Tous')
		const texts = textsOf(renderer)
		expect(texts).toContain('Claire Vernet')
		expect(texts).toContain('Paul Roux')
		expect(texts).toContain('Rose Amblard')
		expect(texts.filter((text) => text === ' · Coordinateur')).toHaveLength(2)
		expect(texts).toContain(' · Guet Pas de Bret')
	})

	it('groups two consecutive messages from the same peer under one header', async () => {
		mockMessages = [
			messageFixture({
				id: 'm-1',
				targetType: 'team',
				targetTeamId: 'team-1',
				authorId: 'user-peer',
				authorName: 'Alpha 1',
				isDescending: false,
				createdAt: '2026-08-17T10:00:00.000Z',
				text: 'Premier message',
			}),
			messageFixture({
				id: 'm-2',
				targetType: 'team',
				targetTeamId: 'team-1',
				authorId: 'user-peer',
				authorName: 'Alpha 1',
				isDescending: false,
				createdAt: '2026-08-17T10:01:00.000Z',
				text: 'Second message',
			}),
		]
		const { renderer } = await renderMessagesScreen()
		await selectTab(renderer, 'Mon équipe')
		const texts = textsOf(renderer)
		expect(texts.filter((text) => text === 'Alpha 1')).toHaveLength(1)
		expect(texts).toContain('Premier message')
		expect(texts).toContain('Second message')
	})

	it('marks an urgent message distinguishably, keeping its background', async () => {
		mockMessages = [messageFixture({ id: 'm-1', targetType: 'operation', urgent: true })]
		const { renderer } = await renderMessagesScreen()
		await selectTab(renderer, 'Tous')
		expect(textsOf(renderer)).toContain('Urgent')
		const style = flattenedBubbleStyle(renderer, 'm-1')
		expect(style.borderColor).toBe(themeColors.light.destructive)
	})
})

function textsContaining(
	renderer: TestRenderer.ReactTestRenderer,
	substring: string,
): Array<unknown> {
	return textsOf(renderer).filter((text) => typeof text === 'string' && text.includes(substring))
}

describe('MessagesScreen — the bubble footer carries send state, never "Lu"', () => {
	it('shows "Envoyé" under the reader’s own confirmed message', async () => {
		mockMessages = [
			messageFixture({
				id: 'm-mine',
				targetType: 'operation',
				authorId: 'user-me',
				authorName: 'Moi',
				isDescending: false,
			}),
		]
		const { renderer } = await renderMessagesScreen()
		await selectTab(renderer, 'Tous')
		expect(textsContaining(renderer, 'Envoyé')).toHaveLength(1)
		expect(textsOf(renderer)).not.toContain('Lu')
	})

	// /spec — time shows once per group (its last item), status shows on
	// every self-sent bubble regardless of position in the group.
	it('carries the group’s time only on the last self-sent bubble, status on every one', async () => {
		mockMessages = [
			messageFixture({
				id: 'm-1',
				targetType: 'operation',
				authorId: 'user-me',
				authorName: 'Moi',
				isDescending: false,
				createdAt: '2026-08-17T10:00:00.000Z',
				text: 'Premier',
			}),
			messageFixture({
				id: 'm-2',
				targetType: 'operation',
				authorId: 'user-me',
				authorName: 'Moi',
				isDescending: false,
				createdAt: '2026-08-17T10:01:00.000Z',
				text: 'Second',
			}),
		]
		const { renderer } = await renderMessagesScreen()
		await selectTab(renderer, 'Tous')
		expect(textsContaining(renderer, 'Envoyé')).toHaveLength(2)
		// Only one of the two carries a time alongside "Envoyé".
		expect(textsContaining(renderer, '·')).toHaveLength(1)
	})
})

function queuedMessageEntry(overrides: Partial<MessageSendEntry> = {}): MessageSendEntry {
	return {
		id: 'queued-1',
		kind: 'message-send',
		operationId: 'op-1',
		targetType: 'asset',
		targetAssetId: 'asset-mine',
		text: 'Point tenu, hors réseau',
		createdAt: Date.parse('2026-08-19T09:00:00.000Z'),
		status: 'pending',
		attempts: 0,
		...overrides,
	}
}

describe('MessagesScreen — offline outbox inlined as bubbles', () => {
	it('shows a message written offline as a pending bubble in its own channel', async () => {
		outbox.entries = [queuedMessageEntry()]
		const { renderer } = await renderMessagesScreen()
		const texts = textsOf(renderer)
		expect(texts).toContain('Point tenu, hors réseau')
		expect(textsContaining(renderer, 'En attente d’envoi')).toHaveLength(1)
	})

	it('inserts a queued entry at its chronological place, even ahead of an already-confirmed message', async () => {
		// The confirmed message reached the server (and so `message.list`, sorted
		// ascending) before the older queued entry finished retrying — e.g. typed
		// while offline, sent seconds before a teammate's message that reached the
		// server first. The queued bubble must still render *before* it.
		mockMessages = [
			messageFixture({
				id: 'm-confirmed',
				targetType: 'team',
				targetTeamId: 'team-1',
				authorId: 'user-peer',
				authorName: 'Alpha 1',
				isDescending: false,
				createdAt: '2026-08-19T09:00:03.000Z',
				text: 'Message confirmé plus récent',
			}),
		]
		outbox.entries = [
			queuedMessageEntry({
				targetType: 'team',
				targetTeamId: 'team-1',
				createdAt: Date.parse('2026-08-19T09:00:00.000Z'),
			}),
		]
		const { renderer } = await renderMessagesScreen()
		await selectTab(renderer, 'Mon équipe')
		const texts = textsOf(renderer)
		const queuedIndex = texts.indexOf('Point tenu, hors réseau')
		const confirmedIndex = texts.indexOf('Message confirmé plus récent')
		expect(queuedIndex).toBeGreaterThan(-1)
		expect(confirmedIndex).toBeGreaterThan(-1)
		expect(queuedIndex).toBeLessThan(confirmedIndex)
	})

	it('does not show a queued entry targeted at a different channel on the wrong tab', async () => {
		outbox.entries = [queuedMessageEntry({ targetType: 'team', targetTeamId: 'team-1' })]
		const { renderer } = await renderMessagesScreen()
		expect(textsOf(renderer)).not.toContain('Point tenu, hors réseau')
		await selectTab(renderer, 'Mon équipe')
		expect(textsOf(renderer)).toContain('Point tenu, hors réseau')
	})

	it('only shows queued messages for this Operation', async () => {
		outbox.entries = [queuedMessageEntry({ id: 'other-op', operationId: 'op-2', text: 'Ailleurs' })]
		const { renderer } = await renderMessagesScreen()
		expect(textsOf(renderer)).not.toContain('Ailleurs')
	})

	it('a failed queued message shows its refusal and is dismissed on tap', async () => {
		outbox.entries = [
			queuedMessageEntry({ status: 'failed', failureReason: 'field.poiOutbox.failureForbidden' }),
		]
		const { renderer } = await renderMessagesScreen()
		expect(textsOf(renderer)).toContain('Refusé : vous n’avez plus le droit de faire cette action.')
		const dismissButton = renderer.root.findByProps({
			accessibilityLabel: 'Ignorer ce message refusé',
		})
		// Acceptance criterion — "aucune cible tactile sous 44 px": the visual
		// text is small, so hitSlop alone must close the gap on every side.
		expect(dismissButton.props.hitSlop).toEqual({ top: 14, bottom: 14, left: 14, right: 14 })
		await act(() => {
			dismissButton.props.onPress()
		})
		expect(outbox.dismiss).toHaveBeenCalledWith('queued-1')
	})

	it('keeps the draft and tells the author when the outbox is full, instead of silently dropping it', async () => {
		mockOutboxSubmit.mockResolvedValueOnce({ kind: 'queued', accepted: false })
		const { renderer } = await renderMessagesScreen()
		const input = renderer.root.findByProps({ placeholder: 'Message au Coordinateur' })
		await act(() => {
			input.props.onChangeText('Ne pars jamais')
		})
		const sendButton = renderer.root.findByProps({ accessibilityLabel: 'Envoyer' })
		await act(async () => {
			await sendButton.props.onPress()
		})
		expect(renderer.root.findByProps({ placeholder: 'Message au Coordinateur' }).props.value).toBe(
			'Ne pars jamais',
		)
		expect(textsOf(renderer)).toContain('File d’attente pleine : non mis en attente')
	})
})

describe('MessagesScreen — one empty state per channel', () => {
	it('shows the Coordinateur-specific empty text on an empty "Coordinateur" tab', async () => {
		const { renderer } = await renderMessagesScreen()
		expect(textsOf(renderer)).toContain('Aucun message avec le Coordinateur pour l’instant.')
	})

	it('shows the Mon-équipe-specific empty text on an empty "Mon équipe" tab', async () => {
		const { renderer } = await renderMessagesScreen()
		await selectTab(renderer, 'Mon équipe')
		expect(textsOf(renderer)).toContain('Aucun message avec votre équipe pour l’instant.')
	})

	it('shows the generic empty text on an empty "Tous" tab, distinct from the other two', async () => {
		const { renderer } = await renderMessagesScreen()
		await selectTab(renderer, 'Tous')
		expect(textsOf(renderer)).toContain('Aucun message pour l’instant.')
	})
})

describe('MessagesScreen — day separator', () => {
	it('shows "Aujourd’hui" for a message created today', async () => {
		mockMessages = [
			messageFixture({
				id: 'm-1',
				targetType: 'operation',
				createdAt: new Date().toISOString(),
			}),
		]
		const { renderer } = await renderMessagesScreen()
		await selectTab(renderer, 'Tous')
		expect(textsOf(renderer)).toContain('Aujourd’hui')
	})
})

describe('MessagesScreen keyboard avoidance and touch target', () => {
	it('wraps the list and composer in the shared keyboard-avoiding view', async () => {
		const { renderer } = await renderMessagesScreen()
		const avoidingView = renderer.root.findByProps({ testID: 'messages-keyboard-avoiding-view' })
		expect(avoidingView.findByType(FlatList)).toBeDefined()
		expect(avoidingView.findByType(TextInput)).toBeDefined()
	})

	// Radius 12, not a circle: the mockup's own send-button shape.
	it('keeps the send button at a 44×44 touch target', async () => {
		const { renderer } = await renderMessagesScreen()
		const sendButton = renderer.root.findByProps({ accessibilityLabel: 'Envoyer' })
		expect(sendButton.type).toBe(TouchableOpacity)
		expect(sendButton.props.style[0]).toEqual(
			expect.objectContaining({ width: 44, height: 44, borderRadius: 12 }),
		)
	})

	// The segmented control's pastille is 40px (not the mockup's 32px, still
	// short of the 44px touch-target floor, a deliberate compromise), sat inside a
	// 4px-padded track, for a 48px bar overall.
	it('keeps every tab pastille at the segmented-control height, in a 48px bar', async () => {
		const { renderer } = await renderMessagesScreen()
		const tab = renderer.root.findByProps({ accessibilityLabel: 'Coordinateur' })
		expect(tab.props.style[0]).toEqual(expect.objectContaining({ height: 40 }))
		const tabBar = renderer.root.findByProps({ accessibilityLabel: 'Coordinateur' }).parent
		expect(tabBar?.props.style).toEqual(expect.objectContaining({ padding: 4 }))
	})
})

describe('MessagesScreen — "Dernier message" button', () => {
	it('does not show the scroll-to-latest button by default (freshly opened, at the bottom)', async () => {
		const { renderer } = await renderMessagesScreen()
		expect(renderer.root.findAllByProps({ accessibilityLabel: 'Dernier message' })).toHaveLength(0)
	})

	it('shows the button once scrolled away from the bottom, and scrolling to it hides it again', async () => {
		const { renderer } = await renderMessagesScreen()
		const list = renderer.root.findByType(FlatList)
		await act(() => {
			list.props.onScrollBeginDrag()
			list.props.onScroll({
				nativeEvent: {
					contentOffset: { y: 0 },
					contentSize: { height: 1000 },
					layoutMeasurement: { height: 400 },
				},
			})
		})
		const button = renderer.root.findByProps({ accessibilityLabel: 'Dernier message' })
		await act(() => {
			button.props.onPress()
		})
		expect(renderer.root.findAllByProps({ accessibilityLabel: 'Dernier message' })).toHaveLength(0)
	})
})

// A cold start with no network used to leave this screen's own `message.list`
// read spinning forever: `isPending` alone can't tell "loading" from "paused, nothing
// in flight" apart, and unlike other screens this one has no restored-cache fallback
// (messages are never persisted). Same precedent as OperationPickerScreen's own
// offline describe block.
describe('MessagesScreen offline cold start', () => {
	beforeEach(() => {
		mockMessagesGenuinelyPending = true
		onlineManager.setOnline(false)
	})

	afterEach(() => {
		onlineManager.setOnline(true)
	})

	it('shows the paused placeholder instead of a perpetual spinner', async () => {
		const { renderer } = await renderMessagesScreen()
		expect(textsOf(renderer)).toContain('En attente de liaison')
	})
})

describe('MessagesScreen, dark theme', () => {
	it('paints only dark colors: tabs, bubbles, queued message, composer and jump button', async () => {
		mockMessages = [
			messageFixture({ id: 'm-received', targetType: 'operation', authorId: 'user-pc' }),
			messageFixture({
				id: 'm-sent',
				targetType: 'operation',
				authorId: 'user-me',
				authorName: 'Moi',
				isDescending: false,
			}),
		]
		outbox.entries = [queuedMessageEntry({ targetType: 'operation' })]
		const { renderer } = await renderMessagesScreen({ scheme: 'dark' })
		await selectTab(renderer, 'Tous')
		await act(() => {
			renderer.root.findByType(FlatList).props.onScrollBeginDrag()
			renderer.root.findByType(FlatList).props.onScroll({
				nativeEvent: {
					contentOffset: { y: 0 },
					contentSize: { height: 1000 },
					layoutMeasurement: { height: 400 },
				},
			})
		})
		expect(
			renderer.root.findAllByProps({ accessibilityLabel: 'Dernier message' }),
		).not.toHaveLength(0)
		expect(lightOnlyColors(renderer.root)).toEqual([])
		expect(paintsDarkSurface(renderer.root)).toBe(true)
		const sent = renderer.root.findByProps({ testID: 'message-card-m-sent' })
		expect(sent.props.style).toContainEqual(
			expect.objectContaining({ backgroundColor: themeColors.dark.selfBubble }),
		)
	})
})
