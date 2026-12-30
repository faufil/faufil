import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

import type { MessagePlaces } from '../hooks/useMessagePlaces'
import {
	BUBBLE_TEXT_SIZE,
	LINE_HEIGHT,
	MessageMentionChip,
	mentionGeometry,
} from './MessageMention'

// Lato's ascent and descent, in em.
const ASCENT = 0.987
const DESCENT = 0.213

describe('mentionGeometry', () => {
	for (const fontScale of [1, 1.3, 2]) {
		const size = BUBBLE_TEXT_SIZE * fontScale
		const line = LINE_HEIGHT * fontScale
		// Where the line box starts, above the drawn baseline.
		const lineTop = (ASCENT - DESCENT) * size * 0.5 + line / 2

		it(`covers the Android line box before measuring, at font scale ${fontScale}`, () => {
			const { chipTop, chipHeight } = mentionGeometry(fontScale, 'android')
			expect(chipHeight).toBeCloseTo(line)
			// The box sits on the baseline.
			expect(-chipTop).toBeCloseTo(lineTop, 1)
		})

		it(`covers the iOS line box at font scale ${fontScale}`, () => {
			const { chipTop, chipHeight } = mentionGeometry(fontScale, 'ios')
			expect(chipHeight).toBeCloseTo(line)
			// The box sits the unscaled font's descent above the line's bottom.
			expect(chipTop + line - DESCENT * BUBBLE_TEXT_SIZE).toBeCloseTo(0, 1)
		})
	}

	it('puts the chip’s baseline on the text’s once Android has drawn the chip', () => {
		const measured = { ascender: 26.5, lineHeight: 35.7 }
		const geometry = mentionGeometry(2, 'android', measured)
		expect(geometry.chipTop).toBe(-measured.ascender)
		expect(geometry.chipHeight).toBe(measured.lineHeight)
	})

	it('keeps a 44 px touch area, from the measured line when there is one', () => {
		for (const [fontScale, measured] of [
			[1, {}],
			[2, { lineHeight: 35.7 }],
		] as const) {
			const { chipHeight, hitSlop } = mentionGeometry(fontScale, 'android', measured)
			expect(chipHeight + hitSlop.top + hitSlop.bottom).toBeGreaterThanOrEqual(44)
		}
	})
})

describe('MessageMentionChip', () => {
	const places: MessagePlaces = {
		reading: null,
		pois: new Map(),
		poiColors: new Map(),
		visibleAssets: new Map([['asset-1', { lat: 44.7, lon: 5.4 }]]),
		openPlace: jest.fn(),
	}

	async function render(startsParagraph: boolean) {
		let renderer: TestRenderer.ReactTestRenderer | undefined
		await act(async () => {
			renderer = TestRenderer.create(
				createElement(MessageMentionChip, {
					segment: { text: 'VSAV 1', assetId: 'asset-1' },
					isSelf: false,
					places,
					startsParagraph,
				}),
			)
		})
		return renderer as TestRenderer.ReactTestRenderer
	}

	it('gives the chip a touch area of at least 44 px', async () => {
		const chip = (await render(false)).root.findByProps({ testID: 'message-mention-asset-1' })
		const { top, bottom } = chip.props.hitSlop as { top: number; bottom: number }
		const { height } = chip.props.style.at(-1) as { height: number }
		expect(height + top + bottom).toBeGreaterThanOrEqual(44)
	})

	it('keeps font glyphs around the chip, before it only when it opens a paragraph', async () => {
		expect(JSON.stringify((await render(false)).toJSON())).not.toContain('\u200b')
		const opening = JSON.stringify((await render(true)).toJSON())
		expect(opening).toContain('\u200b')
		expect(opening).toContain('\u200d')
	})
})
