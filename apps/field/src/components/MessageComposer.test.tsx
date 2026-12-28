// Imported first so its AsyncStorage mock registers before anything requires the real module.
import { clearMockAsyncStorage } from '../lib/async-storage-fake.test-helpers'

import { moveFile } from '@dr.pogodin/react-native-fs'
import { createI18nInstance } from '@faufil/i18n'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { pick } from '@react-native-documents/picker'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Text, TextInput, TouchableOpacity } from 'react-native'
import { launchCamera, launchImageLibrary } from 'react-native-image-picker'
import TestRenderer, { act } from 'react-test-renderer'

import type { FieldOutboxApi, SubmitOutcome } from '../hooks/useFieldOutbox'
import { MESSAGE_DRAFT_STORAGE_KEY } from '../hooks/useMessageDraft'
import type { OutboxEntry } from '../lib/poi-outbox'
import { AttachMenuSheet } from './AttachMenuSheet'
import { MessageComposer } from './MessageComposer'

const i18n = createI18nInstance('fr')
const mockOnSent = jest.fn()
const submit = jest.fn(async (_entry: OutboxEntry): Promise<SubmitOutcome> => ({ kind: 'sent' }))
const enqueue = jest.fn(async (_entry: OutboxEntry) => true)
const outbox = {
	entries: [],
	enqueue,
	submit,
	cancel: jest.fn(),
	dismiss: jest.fn(),
	retry: jest.fn(),
	drain: jest.fn(),
	registerSending: jest.fn(),
	discardSending: jest.fn(),
	retrySending: jest.fn(),
} as unknown as FieldOutboxApi

async function render() {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n },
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
					onSent: mockOnSent,
				}),
			),
		)
	})
	return renderer.root
}

function texts(root: TestRenderer.ReactTestInstance): string[] {
	return root.findAllByType(Text).map((node) => [node.props.children].flat().join(''))
}

async function pickFrom(root: TestRenderer.ReactTestInstance, kind: 'camera' | 'photos' | 'pdf') {
	await act(async () => {
		root.findByType(AttachMenuSheet).props.onPick(kind)
	})
}

async function pressSend(root: TestRenderer.ReactTestInstance) {
	const send = root
		.findAllByType(TouchableOpacity)
		.find((node) => node.props.accessibilityLabel === 'Envoyer')
	await act(async () => {
		send?.props.onPress()
	})
}

beforeEach(async () => {
	jest.clearAllMocks()
	clearMockAsyncStorage()
})

describe('MessageComposer', () => {
	it('gives back the text written before Android killed the app during the photo', async () => {
		await AsyncStorage.setItem(
			MESSAGE_DRAFT_STORAGE_KEY,
			JSON.stringify({ operationId: 'op-1', text: 'Route coupée au pont' }),
		)
		const root = await render()
		expect(root.findByType(TextInput).props.value).toBe('Route coupée au pont')
	})

	it('saves the text as it is typed, and not for another Operation', async () => {
		await AsyncStorage.setItem(
			MESSAGE_DRAFT_STORAGE_KEY,
			JSON.stringify({ operationId: 'op-other', text: 'Ailleurs' }),
		)
		const root = await render()
		expect(root.findByType(TextInput).props.value).toBe('')
		await act(async () => {
			root.findByType(TextInput).props.onChangeText('Arbre sur la route')
		})
		expect(JSON.parse((await AsyncStorage.getItem(MESSAGE_DRAFT_STORAGE_KEY)) ?? '{}')).toEqual({
			operationId: 'op-1',
			text: 'Arbre sur la route',
		})
	})

	it('a photo goes through the outbox lane with its copy and fixed ids, never the fast path', async () => {
		jest.mocked(launchImageLibrary).mockResolvedValueOnce({
			assets: [
				{
					uri: 'file:///cache/rn_image_picker_1.jpg',
					type: 'image/jpeg',
					fileName: 'IMG_1.jpg',
					fileSize: 640_000,
				},
			],
		})
		const root = await render()
		await pickFrom(root, 'photos')
		expect(root.findByProps({ testID: 'composer-files' })).toBeTruthy()

		await pressSend(root)

		expect(submit).not.toHaveBeenCalled()
		expect(enqueue).toHaveBeenCalledTimes(1)
		const entry = enqueue.mock.calls[0][0]
		if (entry.kind !== 'message-send') throw new Error('expected a message')
		const [attachment] = entry.attachments ?? []
		expect(entry.text).toBe('')
		expect(attachment).toMatchObject({ mimeType: 'image/jpeg', name: 'IMG_1.jpg', size: 640_000 })
		// Relative: iOS moves the app's container on every update.
		expect(attachment.fileName).toBe(`${attachment.id}.jpg`)
		expect(moveFile).toHaveBeenCalledWith(
			'/cache/rn_image_picker_1.jpg',
			`/documents/message-outbox/${attachment.id}.jpg`,
		)
		expect(() => root.findByProps({ testID: 'composer-files' })).toThrow()
		// The list then shows the message the photo went with.
		expect(mockOnSent).toHaveBeenCalledTimes(1)
	})

	// A refused message keeps its draft: the list has nothing new to show.
	it('does not report a message the outbox refused as sent', async () => {
		submit.mockResolvedValueOnce({ kind: 'queued', accepted: false })
		const root = await render()
		await act(async () => {
			root.findByType(TextInput).props.onChangeText('Arbre sur la route')
		})
		await pressSend(root)
		expect(submit).toHaveBeenCalledTimes(1)
		expect(mockOnSent).not.toHaveBeenCalled()
	})

	it('reduces the photo on the phone before it waits: 2048 px, JPEG, HEIC turned compatible', async () => {
		const root = await render()
		await pickFrom(root, 'camera')
		expect(launchCamera).toHaveBeenCalledWith(
			expect.objectContaining({
				maxWidth: 2048,
				maxHeight: 2048,
				quality: 0.8,
				assetRepresentationMode: 'compatible',
				saveToPhotos: false,
			}),
		)
	})

	it('a refused camera says where to allow it, the gallery staying usable', async () => {
		jest.mocked(launchCamera).mockResolvedValueOnce({ errorCode: 'permission' })
		const root = await render()
		await pickFrom(root, 'camera')
		expect(texts(root)).toEqual(
			expect.arrayContaining([
				'Autorisez l’appareil photo dans les réglages',
				'Ouvrir les réglages',
			]),
		)
		const attach = root.findByProps({ testID: 'composer-attach' })
		expect(attach.props.disabled).toBe(false)
	})

	it('a PDF over 10 MB is refused on the spot with its reason, and not copied', async () => {
		jest
			.mocked(pick)
			.mockResolvedValueOnce([
				{ uri: 'content://docs/1', name: 'Plan complet.pdf', size: 11 * 1024 * 1024 },
			] as unknown as Awaited<ReturnType<typeof pick>>)
		const root = await render()
		await pickFrom(root, 'pdf')
		expect(texts(root)).toContain('Plan complet.pdf : 10 Mo maximum')
	})
})
