// Imported first so its AsyncStorage mock registers before anything requires the real module.
import { clearMockAsyncStorage } from '../lib/async-storage-fake.test-helpers'

import { createI18nInstance } from '@faufil/i18n'
import { NavigationContext } from '@react-navigation/native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Text, TextInput, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { FieldOutboxApi, SubmitOutcome } from '../hooks/useFieldOutbox'
import type { MessageSendEntry, OutboxEntry } from '../lib/poi-outbox'
import { MessageComposer } from './MessageComposer'

const DRONE = '11111111-1111-4111-8111-111111111111'
const COL = '22222222-2222-4222-8222-222222222222'
const ROMEYER = '33333333-3333-4333-8333-333333333333'
const VTT = '44444444-4444-4444-8444-444444444444'

jest.mock('../lib/trpc', () => {
	const query = (key: string, data: unknown) => ({
		queryOptions: () => ({ queryKey: [key], queryFn: async () => data }),
	})
	const position = (assetId: string, assetName: string, teamName: string | null) => ({
		assetId,
		assetName,
		icon: 'Footprints',
		color: '#15803d',
		lat: 44.7,
		lon: 5.45,
		lastCapturedAt: '2026-12-28T14:01:00.000Z',
		statusCode: null,
		teamName,
	})
	return {
		useTRPC: () => ({
			position: {
				listMyOrganizationCurrentAssets: query('positions', [
					position('11111111-1111-4111-8111-111111111111', 'Drone de veille', 'Guets'),
					position('22222222-2222-4222-8222-222222222222', 'Patrouille col des Caux', null),
					position('44444444-4444-4444-8444-444444444444', 'VTT de liaison', 'Véhicules'),
				]),
			},
			assignment: {
				listMyOrganizationRoster: query('roster', [
					{
						assetId: '22222222-2222-4222-8222-222222222222',
						assetName: 'Patrouille col des Caux',
						assetTypeIcon: 'Footprints',
						statusCode: null,
						teamName: 'Patrouilles',
					},
					// In Pause: listed all the same, a mention carries no position.
					{
						assetId: '33333333-3333-4333-8333-333333333333',
						assetName: 'Patrouille Roméyer',
						assetTypeIcon: 'Footprints',
						statusCode: 'unavailable',
						teamName: 'Patrouilles',
					},
				]),
			},
		}),
	}
})

const i18n = createI18nInstance('fr')
const submit = jest.fn(async (_entry: OutboxEntry): Promise<SubmitOutcome> => ({ kind: 'sent' }))
const outbox = { entries: [], submit, enqueue: jest.fn() } as unknown as FieldOutboxApi

let renderer: TestRenderer.ReactTestRenderer | null = null

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

beforeEach(() => {
	jest.clearAllMocks()
	clearMockAsyncStorage()
})

afterEach(async () => {
	if (renderer) await act(() => renderer?.unmount())
	renderer = null
})

async function render() {
	const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: 0, retry: false } } })
	const navigation = { navigate: jest.fn(), addListener: () => () => {} }
	await act(async () => {
		renderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n },
				createElement(
					QueryClientProvider,
					{ client: queryClient },
					createElement(
						NavigationContext.Provider,
						{ value: navigation as never },
						createElement(MessageComposer, {
							operationId: 'op-1',
							assignment: { assetId: 'asset-mine', teamId: null },
							activeChannel: 'asset',
							fieldRepliesEnabled: true,
							outbox,
							lastReading: null,
							isPaused: false,
							replyTo: null,
							onClearReply: () => {},
							onSent: () => {},
						}),
					),
				),
			),
		)
	})
	await act(async () => new Promise((resolve) => setTimeout(resolve, 0))) // The queries answer
	return (renderer as unknown as TestRenderer.ReactTestRenderer).root
}

type Root = TestRenderer.ReactTestInstance

const field = (root: Root) => root.findByType(TextInput)

// What the phone does as one types: the text changes, then the caret moves to `caret`.
async function type(root: Root, text: string, caret = text.length) {
	await act(async () => {
		field(root).props.onChangeText(text)
	})
	await act(async () => {
		field(root).props.onSelectionChange({
			nativeEvent: { selection: { start: caret, end: caret } },
		})
	})
	await act(async () => new Promise((resolve) => setTimeout(resolve, 0))) // The list's queries
}

// The text of nested Text children, in order.
function childText(node: unknown): string {
	if (typeof node === 'string') return node
	if (Array.isArray(node)) return node.map(childText).join('')
	const props = (node as { props?: { children?: unknown } } | null)?.props
	return props ? childText(props.children) : ''
}

// The field's text, whether it holds a plain value or the styled names.
function fieldText(root: Root): string {
	const { value, children } = field(root).props
	return typeof value === 'string' ? value : childText(children)
}

const listed = (root: Root) =>
	root
		.findAllByProps({ testID: 'composer-mention-list' })
		.slice(0, 1)
		.flatMap((list) => list.findAllByType(TouchableOpacity))
		.map((row) => row.props.accessibilityLabel as string)

async function pick(root: Root, assetId: string) {
	const row = root
		.findAllByType(TouchableOpacity)
		.find((node) => node.props.testID === `composer-mention-${assetId}`)
	await act(async () => {
		row?.props.onPress()
	})
}

async function send(root: Root): Promise<MessageSendEntry> {
	const button = root
		.findAllByType(TouchableOpacity)
		.find((node) => node.props.accessibilityLabel === 'Envoyer')
	await act(async () => {
		button?.props.onPress()
	})
	return submit.mock.calls[0]?.[0] as MessageSendEntry
}

describe('Mentionner un Moyen', () => {
	it('opens the list on an @ starting a word, with each Moyen and its Équipe', async () => {
		const root = await render()
		await type(root, 'On y retrouve @')
		expect(listed(root)).toEqual([
			'Drone de veille, Guets',
			'Patrouille col des Caux, Patrouilles',
			'Patrouille Roméyer, Patrouilles',
			'VTT de liaison, Véhicules',
		])
	})

	it('opens nothing for an @ inside a word', async () => {
		const root = await render()
		await type(root, 'ecrire a jean@')
		expect(listed(root)).toEqual([])
	})

	it('filters on the start of any word of the name, without accents or capitals', async () => {
		const root = await render()
		await type(root, '@rome')
		expect(listed(root)).toEqual(['Patrouille Roméyer, Patrouilles'])
		await type(root, '@CAU')
		expect(listed(root)).toEqual(['Patrouille col des Caux, Patrouilles'])
		await type(root, '@eille')
		expect(listed(root)).toEqual([])
	})

	it('writes the chosen name in the field, styled, and sends it as a mention', async () => {
		const root = await render()
		await type(root, 'On y retrouve @dro')
		await pick(root, DRONE)
		expect(listed(root)).toEqual([])
		expect(fieldText(root)).toBe('On y retrouve @Drone de veille ')
		expect(field(root).props.selection).toEqual({ start: 31, end: 31 })
		expect(
			field(root)
				.findAllByType(Text)
				.some((node) => node.props.children === '@Drone de veille'),
		).toBe(true)

		const entry = await send(root)
		expect(entry.text).toBe('On y retrouve @Drone de veille')
		expect(entry.mentions).toEqual([{ assetId: DRONE, start: 14, length: 16 }])
	})

	it('lists a Moyen in Pause, since a mention carries no position', async () => {
		const root = await render()
		await type(root, '@')
		await pick(root, ROMEYER)
		expect((await send(root)).mentions).toEqual([{ assetId: ROMEYER, start: 0, length: 19 }])
	})

	it('turns an edited name back into ordinary text', async () => {
		const root = await render()
		await type(root, '@')
		await pick(root, DRONE)
		await type(root, '@Drone de veile ', 15) // A letter taken out of the name
		expect(field(root).props.value).toBe('@Drone de veile ')
		expect((await send(root)).mentions).toBeUndefined()
	})

	it('moves the mentions with what is written before them, emojis included', async () => {
		const root = await render()
		await type(root, 'Va @')
		await pick(root, VTT)
		await type(root, 'Va 🚑 @VTT de liaison ', 5) // An emoji is two UTF-16 units
		await type(root, 'Va 🚑 @VTT de liaison et @', 26)
		await pick(root, COL)
		const entry = await send(root)
		expect(entry.text).toBe('Va 🚑 @VTT de liaison et @Patrouille col des Caux')
		expect(entry.mentions).toEqual([
			{ assetId: VTT, start: 6, length: 15 },
			{ assetId: COL, start: 25, length: 24 },
		])
	})

	it('keeps a mention through an autocorrection of the word before it', async () => {
		const root = await render()
		await type(root, 'Rejoingez @')
		await pick(root, DRONE)
		await type(root, 'Rejoignez @Drone de veille ', 9) // The keyboard rewrote the first word
		const entry = await send(root)
		expect(entry.mentions).toEqual([{ assetId: DRONE, start: 10, length: 16 }])
	})

	it('starts empty again once sent', async () => {
		const root = await render()
		await type(root, '@')
		await pick(root, DRONE)
		await send(root)
		expect(field(root).props.value).toBe('')
		await type(root, 'Drone de veille')
		submit.mockClear()
		expect((await send(root)).mentions).toBeUndefined()
	})
})
