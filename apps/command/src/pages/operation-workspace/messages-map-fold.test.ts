import { describe, expect, it, vi } from 'vitest'

import { DEFAULT_CONVERSATION_WIDTH_PX, clampConversationWidthPx } from './messages-layout'
import { THREE_COLUMNS_MIN_WIDTH_PX, messagesLayout, withRevealMap } from './messages-map-fold'
import type { MessagesPanelProps } from './use-messages-panel'

type MapCallbacks = Pick<MessagesPanelProps, 'onCenterOnAsset' | 'onShowPointOnMap'>

// The row is the window minus the icon rail: 224 px expanded, 56 px collapsed (icon-rail.tsx).
const RAIL_PX = { expanded: 224, collapsed: 56 } as const
const rowAt = (windowPx: number, rail: keyof typeof RAIL_PX) => windowPx - RAIL_PX[rail]

describe('messagesLayout', () => {
	it('needs 1106 px of row for the three columns', () => {
		expect(THREE_COLUMNS_MIN_WIDTH_PX).toBe(280 + 520 + 6 + 300)
	})

	it.each([
		[768, 'expanded'],
		[768, 'collapsed'],
		[1024, 'expanded'],
		[1024, 'collapsed'],
		[1100, 'expanded'],
		[1100, 'collapsed'],
		[1280, 'expanded'],
	] as const)('folds the map at %i px, menu %s', (windowPx, rail) => {
		expect(messagesLayout(DEFAULT_CONVERSATION_WIDTH_PX, windowPx, rowAt(windowPx, rail))).toEqual({
			mapFolded: true,
		})
	})

	it.each([
		[1280, 'collapsed'],
		[1440, 'expanded'],
		[1440, 'collapsed'],
		[1920, 'expanded'],
	] as const)('keeps the three columns in the row at %i px, menu %s', (windowPx, rail) => {
		const row = rowAt(windowPx, rail)
		const layout = messagesLayout(DEFAULT_CONVERSATION_WIDTH_PX, windowPx, row)
		if (layout.mapFolded) throw new Error('map folded')
		expect(row - 280 - layout.conversationWidthPx - 6).toBeGreaterThanOrEqual(300)
	})

	it('leaves 1440 px and more as before', () => {
		for (const windowPx of [1440, 1536, 1920]) {
			for (const rail of ['expanded', 'collapsed'] as const) {
				expect(messagesLayout(700, windowPx, rowAt(windowPx, rail))).toEqual({
					mapFolded: false,
					conversationWidthPx: clampConversationWidthPx(700, windowPx),
				})
			}
		}
	})

	it('gives back the chosen width when the window widens again', () => {
		expect(messagesLayout(900, 1100, rowAt(1100, 'expanded')).mapFolded).toBe(true)
		expect(messagesLayout(900, 1920, rowAt(1920, 'expanded'))).toEqual({
			mapFolded: false,
			conversationWidthPx: 900,
		})
	})
})

describe('withRevealMap', () => {
	const point = { lat: 44.7, lon: 5.4 }

	it('leaves the callbacks alone while the map shows', () => {
		const props: MapCallbacks = { onCenterOnAsset: vi.fn(), onShowPointOnMap: vi.fn() }
		expect(withRevealMap(props, undefined)).toBe(props)
	})

	it('opens the map before centering on an asset or a point', () => {
		const calls: string[] = []
		const base: MapCallbacks = {
			onCenterOnAsset: (id) => calls.push(`center ${id}`),
			onShowPointOnMap: (id) => calls.push(`point ${id}`),
		}
		const props = withRevealMap(base, () => calls.push('reveal'))
		props.onCenterOnAsset('a1')
		props.onShowPointOnMap?.('a2', point)
		expect(calls).toEqual(['reveal', 'center a1', 'reveal', 'point a2'])
	})

	it('adds no « show on map » where the host has none', () => {
		const props = withRevealMap<MapCallbacks>({ onCenterOnAsset: vi.fn() }, vi.fn())
		expect(props.onShowPointOnMap).toBeUndefined()
	})
})
