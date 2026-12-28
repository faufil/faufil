import type { MessageLocation } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import TestRenderer, { act } from 'react-test-renderer'

import { type MessagePlaces, MessagePlacesContext } from '../hooks/useMessagePlaces'
import { MENTION_CHIP_HEIGHT, MENTION_HIT_SLOP, MessageBody } from './MessageBody'

const ASSET = 'asset-1'

const poi: MessageLocation = {
	kind: 'poi',
	id: 'poi-1',
	name: 'Citerne de Laval',
	icon: null,
	lat: 44.6824,
	lon: 5.4513,
	positionAt: null,
}

function places(overrides: Partial<MessagePlaces> = {}): MessagePlaces {
	return {
		reading: null,
		pois: new Map(),
		poiColors: new Map(),
		visibleAssets: new Map([[ASSET, { lat: 44.7, lon: 5.4 }]]),
		openPlace: jest.fn(),
		...overrides,
	}
}

async function render(props: Parameters<typeof MessageBody>[0], value: MessagePlaces) {
	const i18n = createI18nInstance('fr')
	let renderer: TestRenderer.ReactTestRenderer | undefined
	await act(async () => {
		renderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n },
				createElement(MessagePlacesContext.Provider, { value }, createElement(MessageBody, props)),
			),
		)
	})
	return renderer as TestRenderer.ReactTestRenderer
}

function allText(renderer: TestRenderer.ReactTestRenderer): string {
	return renderer.root
		.findAll((node) => typeof node.props.children === 'string')
		.map((node) => node.props.children as string)
		.join('|')
}

describe('MessageBody', () => {
	it('leaves out a text that only repeats the place’s label', async () => {
		const renderer = await render(
			{
				messageId: 'm1',
				text: 'Citerne de Laval (44.68240, 5.45130)',
				location: poi,
				isSelf: false,
			},
			places(),
		)
		expect(allText(renderer)).not.toContain('(44.68240')
		expect(allText(renderer)).toContain('Citerne de Laval')
	})

	it('opens the map on a mentioned Moyen this phone shows', async () => {
		const value = places()
		const renderer = await render(
			{
				messageId: 'm2',
				text: 'Rejoignez VSAV 1 au col',
				mentions: [{ assetId: ASSET, start: 10, length: 6 }],
				isSelf: false,
			},
			value,
		)
		const chip = renderer.root.find((node) => node.props.accessibilityRole === 'link')
		act(() => chip.props.onPress())
		expect(value.openPlace).toHaveBeenCalledWith(
			expect.objectContaining({ located: { id: ASSET, lat: 44.7, lon: 5.4 } }),
		)
	})

	it('gives a mention a touch area of at least 44 px', async () => {
		const renderer = await render(
			{
				messageId: 'm5',
				text: 'Rejoignez VSAV 1 au col',
				mentions: [{ assetId: ASSET, start: 10, length: 6 }],
				isSelf: true,
			},
			places(),
		)
		const chip = renderer.root.findByProps({ testID: `message-mention-${ASSET}` })
		expect(chip.props.hitSlop).toBe(MENTION_HIT_SLOP)
		const slop = chip.props.hitSlop as typeof MENTION_HIT_SLOP
		expect(MENTION_CHIP_HEIGHT + slop.top + slop.bottom).toBeGreaterThanOrEqual(44)
	})

	it('writes a Moyen the phone does not show in bold, without action', async () => {
		const renderer = await render(
			{
				messageId: 'm3',
				text: 'Rejoignez VSAV 1 au col',
				mentions: [{ assetId: ASSET, start: 10, length: 6 }],
				isSelf: false,
			},
			places({ visibleAssets: new Map() }),
		)
		expect(renderer.root.findAll((node) => node.props.accessibilityRole === 'link')).toHaveLength(0)
		expect(allText(renderer)).toContain('VSAV 1')
	})

	it('says « en Pause » for « Ma position » without coordinates and opens nothing', async () => {
		const self: MessageLocation = {
			...poi,
			kind: 'self',
			id: null,
			name: null,
			lat: null,
			lon: null,
		}
		const renderer = await render(
			{ messageId: 'm4', text: 'Ma position', location: self, isSelf: true },
			places(),
		)
		expect(allText(renderer)).toContain('en Pause')
		expect(renderer.root.findAll((node) => node.props.accessibilityRole === 'button')).toHaveLength(
			0,
		)
	})
})
