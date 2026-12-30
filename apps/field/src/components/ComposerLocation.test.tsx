// Imported first so its AsyncStorage mock registers before anything requires the real module.
import { clearMockAsyncStorage } from '../lib/async-storage-fake.test-helpers'

import { createI18nInstance } from '@faufil/i18n'
import { NavigationContext } from '@react-navigation/native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Text, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { FieldOutboxApi, SubmitOutcome } from '../hooks/useFieldOutbox'
import { cancelPointPick, finishPointPick, takePickedPoint } from '../lib/map-point-pick'
import type { MessageSendEntry, OutboxEntry } from '../lib/poi-outbox'
import { AttachLocationSheet } from './AttachLocationSheet'
import { AttachMenuSheet } from './AttachMenuSheet'
import { BottomSheet } from './BottomSheet'
import { MessageComposer } from './MessageComposer'

const POI_ID = '11111111-1111-4111-8111-111111111111'
const ASSET_ID = '22222222-2222-4222-8222-222222222222'
const PAUSED_ID = '33333333-3333-4333-8333-333333333333'

jest.mock('../lib/trpc', () => {
	const query = (key: string, data: unknown) => ({
		queryOptions: () => ({ queryKey: [key], queryFn: async () => data }),
	})
	return {
		useTRPC: () => ({
			poi: {
				list: query('poi', [
					{ id: POI_ID, name: 'Citerne de Laval', poiTypeId: 't1', lat: 44.69, lon: 5.45 },
				]),
			},
			poiType: { list: query('poiType', [{ id: 't1', icon: 'Droplets', color: '#1d4ed8' }]) },
			position: {
				listMyOrganizationCurrentAssets: query('positions', [
					{
						assetId: ASSET_ID,
						assetName: '4x4 Laval',
						icon: 'Car',
						color: '#1d4ed8',
						lat: 44.7,
						lon: 5.45,
						lastCapturedAt: '2026-12-28T14:01:00.000Z',
					},
				]),
			},
			assignment: {
				listMyOrganizationRoster: query('roster', [
					{
						assetId: PAUSED_ID,
						assetName: 'Drone de veille',
						assetTypeIcon: 'Plane',
						statusCode: 'unavailable',
					},
				]),
			},
		}),
	}
})

const i18n = createI18nInstance('fr')
const submit = jest.fn(async (_entry: OutboxEntry): Promise<SubmitOutcome> => ({ kind: 'sent' }))
const outbox = { entries: [], submit, enqueue: jest.fn() } as unknown as FieldOutboxApi
const navigate = jest.fn()
const READING = { lat: 44.68, lon: 5.45, accuracy: 5, capturedAt: new Date('2026-12-28T14:05:00Z') }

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
	cancelPointPick()
	takePickedPoint()
})

async function render(isPaused = false) {
	const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: 0, retry: false } } })
	const navigation = { navigate, addListener: () => () => {} }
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
							lastReading: READING as never,
							isPaused,
							replyTo: null,
							onClearReply: () => {},
							onSent: () => {},
						}),
					),
				),
			),
		)
	})
	return (renderer as unknown as TestRenderer.ReactTestRenderer).root
}

const row = (root: TestRenderer.ReactTestInstance, testID: string) =>
	root.findAllByType(TouchableOpacity).find((node) => node.props.testID === testID)

const texts = (root: TestRenderer.ReactTestInstance) =>
	root.findAllByType(Text).map((node) => [node.props.children].flat().join(''))

async function openPlaceSheet(root: TestRenderer.ReactTestInstance) {
	await act(async () => {
		root.findByType(AttachMenuSheet).props.onPick('location')
	})
	await act(async () => new Promise((resolve) => setTimeout(resolve, 0))) // The queries answer
}

// Touches a row, then lets the sheet finish closing, as on the phone.
async function choose(root: TestRenderer.ReactTestInstance, testID: string) {
	await act(async () => {
		root.findByProps({ testID }).props.onPress()
	})
	await act(async () => {
		root.findByType(AttachLocationSheet).findByType(BottomSheet).props.onDismissed()
	})
}

async function send(root: TestRenderer.ReactTestInstance) {
	const button = root
		.findAllByType(TouchableOpacity)
		.find((node) => node.props.accessibilityLabel === 'Envoyer')
	await act(async () => {
		button?.props.onPress()
	})
	return button
}

describe('Joindre un lieu', () => {
	it('is the fourth choice of the attach menu', async () => {
		const root = await render()
		expect(root.findByType(AttachMenuSheet).props.filesFull).toBe(false)
		await act(async () => {
			root.findByProps({ testID: 'composer-attach' }).props.onPress()
		})
		expect(texts(root)).toEqual(
			expect.arrayContaining([
				'Prendre une photo',
				'Choisir une photo',
				'Choisir un PDF',
				'Joindre un lieu',
			]),
		)
	})

	it('lists the POI with its distance and the Moyens, a paused one greyed with the reason', async () => {
		const root = await render()
		await openPlaceSheet(root)
		const sheet = texts(root.findByType(AttachLocationSheet))
		expect(sheet).toEqual(
			expect.arrayContaining(['Citerne de Laval', 'à 1,1 km', '4x4 Laval', 'Drone de veille']),
		)
		expect(row(root, `attach-location-asset-${PAUSED_ID}`)?.props.disabled).toBe(true)
		expect(sheet).toContain('en Pause')
	})

	it('sends a POI alone: no text, the place frozen as chosen', async () => {
		const root = await render()
		await openPlaceSheet(root)
		await choose(root, `attach-location-poi-${POI_ID}`)
		expect(texts(root.findByProps({ testID: 'composer-location' }))).toContain('Citerne de Laval')
		await send(root)
		const entry = submit.mock.calls[0]?.[0] as MessageSendEntry
		expect(entry.text).toBe('')
		expect(entry.location).toEqual({
			kind: 'poi',
			id: POI_ID,
			name: 'Citerne de Laval',
			icon: 'Droplets',
			lat: 44.69,
			lon: 5.45,
		})
		expect(root.findAllByProps({ testID: 'composer-location' })).toHaveLength(0)
	})

	it('joins a Moyen with its position and the time of it', async () => {
		const root = await render()
		await openPlaceSheet(root)
		await choose(root, `attach-location-asset-${ASSET_ID}`)
		await send(root)
		expect((submit.mock.calls[0]?.[0] as MessageSendEntry).location).toEqual({
			kind: 'asset',
			id: ASSET_ID,
			name: '4x4 Laval',
			icon: 'Car',
			lat: 44.7,
			lon: 5.45,
			positionAt: '2026-12-28T14:01:00.000Z',
		})
	})

	it('removes the place with its cross, leaving nothing to send', async () => {
		const root = await render()
		await openPlaceSheet(root)
		await choose(root, 'attach-location-self')
		await act(async () => {
			root.findByProps({ testID: 'composer-location-remove' }).props.onPress()
		})
		expect(root.findAllByProps({ testID: 'composer-location' })).toHaveLength(0)
		expect((await send(root))?.props.disabled).toBe(true)
	})

	it('joins « Ma position » from the cached reading, as « self »', async () => {
		const root = await render()
		await openPlaceSheet(root)
		await choose(root, 'attach-location-self')
		await send(root)
		expect((submit.mock.calls[0]?.[0] as MessageSendEntry).location).toEqual({
			kind: 'self',
			lat: 44.68,
			lon: 5.45,
			positionAt: '2026-12-28T14:05:00.000Z',
		})
	})

	it('greys « Ma position » during a Pause', async () => {
		const root = await render(true)
		await openPlaceSheet(root)
		expect(row(root, 'attach-location-self')?.props.disabled).toBe(true)
	})

	it('goes to the Map to aim, and joins the point chosen there', async () => {
		const root = await render()
		await openPlaceSheet(root)
		await choose(root, 'attach-location-map')
		expect(navigate).toHaveBeenCalledWith('Map')
		await act(async () => finishPointPick({ lat: 44.6912, lon: 5.4431 }))
		expect(texts(root.findByProps({ testID: 'composer-location' }))).toContain('44.69120, 5.44310')
		await send(root)
		expect((submit.mock.calls[0]?.[0] as MessageSendEntry).location).toEqual({
			kind: 'point',
			lat: 44.6912,
			lon: 5.4431,
		})
	})
})
