import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { SendRow } from '../lib/sends'
import { SendsSheet } from './SendsSheet'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

async function render(rows: SendRow[], internet: 'wifi' | 'offline' = 'wifi', serverDown = false) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n },
				createElement(SendsSheet, {
					visible: true,
					onClose: jest.fn(),
					internet,
					serverDown,
					rows,
				}),
			),
		)
	})
	return renderer.root.findAllByType(Text).map((node) => node.props.children)
}

describe('SendsSheet', () => {
	it('shows internet and how it goes', async () => {
		expect(await render([], 'offline')).toEqual(
			expect.arrayContaining(['Internet', 'Pas de réseau', 'Rien d’envoyé depuis 24 h']),
		)
	})

	it('lists each send with its state, a message quoted', async () => {
		const at = new Date(2026, 11, 29, 15, 7).getTime()
		const texts = await render([
			{ id: 'm', kind: 'message-send', text: 'On arrive', channel: 'wifi', at, state: 'sending' },
			{ id: 'p', kind: 'poi-create', channel: 'offline', at, state: 'waiting' },
			{ id: 's', kind: 'asset-set-status', channel: 'cellular', at, state: 'received' },
		])
		expect(texts).toEqual(
			expect.arrayContaining([
				'« On arrive »',
				'Pas encore reçu',
				'Point',
				'Attend internet',
				'Statut',
				'Reçu en données mobiles à 15:07',
			]),
		)
	})

	it('says the channel then the time, as the maquette does', async () => {
		const at = new Date(2026, 11, 29, 15, 5).getTime()
		const texts = await render([
			{ id: 'w', kind: 'poi-create', channel: 'wifi', at, state: 'received' },
			{ id: 'b', kind: 'poi-create', channel: 'beacon', at, state: 'received' },
		])
		expect(texts).toEqual(
			expect.arrayContaining(['Reçu en Wi-Fi à 15:05', 'Reçu par la balise à 15:05']),
		)
	})

	it('never says « Pas de réseau » beside a send the server received', async () => {
		const at = new Date(2026, 11, 29, 15, 7).getTime()
		const texts = await render([
			{ id: 'r', kind: 'poi-create', channel: 'offline', at, state: 'received' },
		])
		expect(texts).toContain('Reçu à 15:07')
		expect(texts.join(' ')).not.toContain('Pas de réseau')
	})

	it('says the server is out of reach when the network is there, as the pill does', async () => {
		const at = new Date(2026, 11, 29, 15, 7).getTime()
		const rows: SendRow[] = [{ id: 'p', kind: 'poi-create', channel: 'wifi', at, state: 'waiting' }]
		const texts = await render(rows, 'wifi', true)
		expect(texts).toEqual(expect.arrayContaining(['Serveur injoignable', 'Attend le serveur']))
		expect(texts.join(' ')).not.toMatch(/Pas de réseau|Attend internet/)
	})
})
