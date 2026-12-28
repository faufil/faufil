import { AccessibilityInfo, Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { ForegroundNotice } from '../lib/notifications/foreground-notice'

const mockUseScreenReaderEnabled = jest.fn(() => false)
jest.mock('../hooks/useScreenReaderEnabled', () => ({
	useScreenReaderEnabled: () => mockUseScreenReaderEnabled(),
}))
jest.mock('../hooks/useSafeAreaTopInset', () => ({ useSafeAreaTopInset: () => 47 }))

let mockEmit: ((notice: ForegroundNotice) => void) | null = null
jest.mock('../lib/notifications', () => ({
	notificationProvider: {
		onForegroundNotice: (listener: (notice: ForegroundNotice) => void) => {
			mockEmit = listener
			return () => {
				mockEmit = null
			}
		},
	},
}))

import {
	FOREGROUND_NOTICE_DURATION_MS,
	FOREGROUND_NOTICE_SCREEN_READER_DURATION_MS,
} from '../hooks/useForegroundNotice'
import { sosButtonFrame } from '../lib/map-chrome-layout'
import { ForegroundNoticeBanner, foregroundNoticeTop } from './ForegroundNoticeBanner'

const urgent: ForegroundNotice = {
	key: 'msg-1',
	title: 'Urgent : PC',
	body: 'Rejoignez le poste',
	data: { target: 'Messages' },
}

beforeEach(() => {
	mockUseScreenReaderEnabled.mockReturnValue(false)
	jest.useFakeTimers()
})

afterEach(() => {
	jest.useRealTimers()
})

async function render(onOpen = jest.fn(), onMap = true) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(<ForegroundNoticeBanner onMap={onMap} onOpen={onOpen} />)
	})
	return renderer
}

async function emit(notice: ForegroundNotice) {
	await act(() => mockEmit?.(notice))
}

function texts(renderer: TestRenderer.ReactTestRenderer) {
	return renderer.root.findAllByType(Text).map((node) => node.props.children)
}

describe('ForegroundNoticeBanner', () => {
	it('shows nothing until a notification arrives with the app open', async () => {
		const renderer = await render()
		expect(renderer.toJSON()).toBeNull()
		await emit(urgent)
		expect(texts(renderer)).toEqual(['Urgent : PC', 'Rejoignez le poste'])
	})

	it('opens what the notification would have opened, then goes', async () => {
		const onOpen = jest.fn()
		const renderer = await render(onOpen)
		await emit(urgent)
		await act(() => renderer.root.findByProps({ testID: 'foreground-notice' }).props.onPress())
		expect(onOpen).toHaveBeenCalledWith({ target: 'Messages' })
		expect(renderer.toJSON()).toBeNull()
	})

	it('is read as a button by a screen reader, and announced on iPhone', async () => {
		const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
		const renderer = await render()
		await emit(urgent)
		const card = renderer.root.findByProps({ testID: 'foreground-notice' })
		expect(card.props.accessibilityRole).toBe('button')
		expect(card.props.accessibilityLabel).toBe('Urgent : PC. Rejoignez le poste')
		expect(announce).toHaveBeenCalledWith('Urgent : PC. Rejoignez le poste', { priority: 'low' })
	})

	it('goes on its own, later with a screen reader on', async () => {
		const renderer = await render()
		await emit(urgent)
		await act(() => jest.advanceTimersByTime(FOREGROUND_NOTICE_DURATION_MS))
		expect(renderer.toJSON()).toBeNull()

		mockUseScreenReaderEnabled.mockReturnValue(true)
		const withReader = await render()
		await emit({ ...urgent, key: 'msg-2' })
		await act(() => jest.advanceTimersByTime(FOREGROUND_NOTICE_DURATION_MS))
		expect(withReader.toJSON()).not.toBeNull()
		await act(() =>
			jest.advanceTimersByTime(
				FOREGROUND_NOTICE_SCREEN_READER_DURATION_MS - FOREGROUND_NOTICE_DURATION_MS,
			),
		)
		expect(withReader.toJSON()).toBeNull()
	})

	it('shows the latest notification when a second one arrives', async () => {
		const renderer = await render()
		await emit(urgent)
		await emit({ key: 'alert-1', title: 'SOS', body: 'Équipe Alpha', data: { target: 'Alerts' } })
		expect(texts(renderer)).toEqual(['SOS', 'Équipe Alpha'])
	})
})

describe('foregroundNoticeTop', () => {
	it('sits under the SOS button on the map, never over it', () => {
		for (const safeTop of [0, 24, 47, 59]) {
			const sos = sosButtonFrame(safeTop, 390)
			expect(foregroundNoticeTop(true, safeTop, 0)).toBeGreaterThan(sos.y + sos.height)
		}
	})

	it('sits under the Operation header on the other tabs', () => {
		expect(foregroundNoticeTop(false, 47, 110)).toBeGreaterThan(110)
	})
})
