import type { MessageLocation, MessageMention } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { RouterOutputs } from '@/lib/trpc'

import { MessageBubble } from './message-bubble'
import { MessageLocationCard } from './message-location-card'
import { type MessageLocationActions, MessageLocationContext } from './message-location-context'
import { MessageMapBubble } from './message-map-bubble'
import type { AssetPositionRow } from './messages-row-types'

type MessageRow = RouterOutputs['message']['list'][number]

const POI_ID = '11111111-1111-4111-8111-111111111111'
const DRONE_ID = '33333333-3333-4333-8333-333333333333'

const POI: MessageLocation = {
	kind: 'poi',
	id: POI_ID,
	name: 'Citerne de Laval',
	icon: 'Droplets',
	lat: 44.6824,
	lon: 5.4513,
	positionAt: null,
}

function actions(overrides: Partial<MessageLocationActions> = {}): MessageLocationActions {
	return {
		pois: [{ id: POI_ID, lat: 44.6824, lon: 5.4513 }],
		assetIds: new Set([DRONE_ID]),
		positionByAssetId: new Map([[DRONE_ID, { assetId: DRONE_ID } as AssetPositionRow]]),
		showLocation: vi.fn(),
		centerOnAsset: vi.fn(),
		...overrides,
	}
}

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function withLocations(value: MessageLocationActions | null, children: ReactNode) {
	return (
		<I18nextProvider i18n={i18n}>
			<MessageLocationContext.Provider value={value}>{children}</MessageLocationContext.Provider>
		</I18nextProvider>
	)
}

describe('MessageLocationCard', () => {
	it('shows a POI with its coordinates and centres the map on it, without a marker', () => {
		const locations = actions()
		render(withLocations(locations, <MessageLocationCard location={POI} />))
		const card = screen.getByRole('button', { name: /Citerne de Laval/ })
		expect(card.textContent).toContain('44.68240, 5.45130')
		fireEvent.click(card)
		expect(locations.showLocation).toHaveBeenCalledWith({
			lat: 44.6824,
			lon: 5.4513,
			marker: false,
		})
	})

	it('says a POI moved since, and marks where it was', () => {
		const locations = actions({ pois: [{ id: POI_ID, lat: 44.7, lon: 5.4513 }] })
		render(withLocations(locations, <MessageLocationCard location={POI} />))
		const card = screen.getByRole('button', { name: /Citerne de Laval/ })
		expect(card.textContent).toContain('44.68240, 5.45130 · déplacé')
		fireEvent.click(card)
		expect(locations.showLocation).toHaveBeenCalledWith({ lat: 44.6824, lon: 5.4513, marker: true })
	})

	it('says a POI deleted since', () => {
		render(withLocations(actions({ pois: [] }), <MessageLocationCard location={POI} />))
		expect(screen.getByRole('button').textContent).toContain('· supprimé')
	})

	it('shows when a Moyen was seen there', () => {
		const asset: MessageLocation = {
			...POI,
			kind: 'asset',
			name: '4x4 Laval',
			icon: null,
			positionAt: '2026-12-28T14:01:00.000Z',
		}
		render(withLocations(actions(), <MessageLocationCard location={asset} />))
		expect(screen.getByRole('button').textContent).toMatch(/44\.68240, 5\.45130 · vu à \d\d:\d\d/)
	})

	it('does not open a Moyen joined in Pause', () => {
		const asset: MessageLocation = {
			...POI,
			kind: 'asset',
			name: 'Patrouille Romeyer',
			lat: null,
			lon: null,
		}
		render(withLocations(actions(), <MessageLocationCard location={asset} />))
		expect(screen.queryByRole('button')).toBeNull()
		expect(screen.getByText('en Pause')).toBeTruthy()
	})

	it('shows a point as its coordinates and « Point sur la carte »', () => {
		const point: MessageLocation = { ...POI, kind: 'point', id: null, name: null, icon: null }
		render(withLocations(actions(), <MessageLocationCard location={point} />))
		expect(screen.getByText('Point sur la carte')).toBeTruthy()
		expect(screen.getByText('44.68240, 5.45130')).toBeTruthy()
	})

	it('shows the author’s position, or « en Pause » without coordinates', () => {
		const self: MessageLocation = {
			...POI,
			kind: 'self',
			id: null,
			name: null,
			icon: null,
			positionAt: '2026-12-28T14:03:00.000Z',
		}
		const { unmount } = render(withLocations(actions(), <MessageLocationCard location={self} />))
		expect(screen.getByRole('button').textContent).toMatch(/Position de l’auteur à \d\d:\d\d/)
		unmount()
		const paused = { ...self, lat: null, lon: null, positionAt: null }
		render(withLocations(actions(), <MessageLocationCard location={paused} />))
		expect(screen.queryByRole('button')).toBeNull()
		expect(screen.getByText('Ma position')).toBeTruthy()
		expect(screen.getByText('en Pause')).toBeTruthy()
	})

	it('is plain text without a map to show it on', () => {
		render(withLocations(null, <MessageLocationCard location={POI} />))
		expect(screen.queryByRole('button')).toBeNull()
		expect(screen.getByText('Citerne de Laval')).toBeTruthy()
	})
})

const MENTION_TEXT = 'Faites le plein. @Drone de veille vous ouvre la piste.'
const MENTION: MessageMention = { assetId: DRONE_ID, start: 17, length: 16 }

function sent(overrides: Partial<MessageRow>) {
	return {
		id: 'm1',
		text: '',
		authorId: 'u1',
		authorName: 'Claire Vernet',
		isDescending: true,
		urgent: false,
		replyToMessageId: null,
		lat: null,
		lon: null,
		capturedAt: null,
		createdAt: '2026-12-28T13:52:00.000Z',
		attachments: [],
		location: null,
		mentions: [],
		...overrides,
	} as MessageRow
}

function renderBubble(message: MessageRow, locations: MessageLocationActions | null) {
	return render(
		withLocations(
			locations,
			<MessageBubble
				kind="sent"
				message={message}
				quote={undefined}
				onQuoteClick={vi.fn()}
				canShowReceipt={false}
				selectedTargetType="asset"
				authorLabel={null}
				showMeta={false}
			/>,
		),
	)
}

describe('MessageBubble with a place and mentions', () => {
	it('shows the mention as a button that centres the map on the Moyen', () => {
		const locations = actions()
		renderBubble(sent({ text: MENTION_TEXT, mentions: [MENTION] }), locations)
		fireEvent.click(screen.getByRole('button', { name: 'Voir Drone de veille sur la carte' }))
		expect(locations.centerOnAsset).toHaveBeenCalledWith(DRONE_ID)
	})

	it('writes a deleted Moyen’s mention in bold, without action', () => {
		renderBubble(
			sent({ text: MENTION_TEXT, mentions: [MENTION] }),
			actions({ assetIds: new Set() }),
		)
		expect(screen.queryByRole('button')).toBeNull()
		expect(screen.getByText('@Drone de veille').tagName).toBe('STRONG')
	})

	it('writes a mention without position in bold, without action', () => {
		renderBubble(
			sent({ text: MENTION_TEXT, mentions: [MENTION] }),
			actions({ positionByAssetId: new Map() }),
		)
		expect(screen.queryByRole('button')).toBeNull()
	})

	it('leaves out a text that only repeats the place’s label', () => {
		const { container } = renderBubble(
			sent({ text: 'Citerne de Laval (44.68240, 5.45130)', location: POI }),
			actions(),
		)
		expect(container.textContent).not.toContain('(44.68240')
		expect(screen.getByRole('button', { name: /Citerne de Laval/ })).toBeTruthy()
	})

	it('keeps a text of its own above the place', () => {
		const { container } = renderBubble(
			sent({ text: 'Faites le plein ici.', location: POI }),
			actions(),
		)
		expect(container.textContent).toContain('Faites le plein ici.')
		expect(container.querySelector('[data-message-location]')).toBeTruthy()
	})
})

describe('MessageMapBubble with a place', () => {
	it('reads the place’s name rather than its label', () => {
		render(
			withLocations(
				null,
				<MessageMapBubble
					message={sent({ text: 'Citerne de Laval (44.68240, 5.45130)', location: POI })}
					assetName="Binôme Laval"
					placement="anchored"
					othersCount={0}
					cycle={0}
					elapsedMs={0}
					held={false}
					onHold={vi.fn()}
					onRelease={vi.fn()}
					onClose={vi.fn()}
				/>,
			),
		)
		expect(screen.getByText('Citerne de Laval')).toBeTruthy()
	})

	it('keeps a text of its own, then the place’s name', () => {
		render(
			withLocations(
				null,
				<MessageMapBubble
					message={sent({ text: 'Faites le plein ici.', location: POI })}
					assetName="Binôme Laval"
					placement="anchored"
					othersCount={0}
					cycle={0}
					elapsedMs={0}
					held={false}
					onHold={vi.fn()}
					onRelease={vi.fn()}
					onClose={vi.fn()}
				/>,
			),
		)
		expect(screen.getByText(/Faites le plein ici\./)).toBeTruthy()
		expect(screen.getByText('Citerne de Laval')).toBeTruthy()
	})

	function renderBubble(text: string, location: MessageLocation) {
		return render(
			withLocations(
				null,
				<MessageMapBubble
					message={sent({ text, location })}
					assetName="Binôme Laval"
					placement="anchored"
					othersCount={0}
					cycle={0}
					elapsedMs={0}
					held={false}
					onHold={vi.fn()}
					onRelease={vi.fn()}
					onClose={vi.fn()}
				/>,
			),
		)
	}

	it('names « Ma position » after a text of its own, not the text again', () => {
		renderBubble("J'ai besoin d'aide", {
			kind: 'self',
			id: null,
			name: null,
			icon: null,
			lat: 44.6824,
			lon: 5.4513,
			positionAt: '2026-12-28T13:51:00.000Z',
		})
		expect(screen.getAllByText(/J'ai besoin d'aide/)).toHaveLength(1)
		expect(screen.getByText('Ma position')).toBeTruthy()
	})

	it('names a point by its coordinates after a text of its own', () => {
		renderBubble('Rdv ici', {
			kind: 'point',
			id: null,
			name: null,
			icon: null,
			lat: 44.6824,
			lon: 5.4513,
			positionAt: null,
		})
		expect(screen.getAllByText(/Rdv ici/)).toHaveLength(1)
		expect(screen.getByText('44.68240, 5.45130')).toBeTruthy()
	})
})
