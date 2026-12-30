import { fireEvent, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'

import type { MessageLocation } from '@faufil/domain'

import { MessagesComposer } from './messages-composer'
import type { ComposerPlace } from './use-composer-place'

const id = (n: number) => `0000000${n}-0000-4000-8000-000000000000`
const at = '2026-12-28T14:01:00.000Z'

const BASE_PROPS = {
	threadLabel: 'Binôme Laval',
	draft: '',
	onDraftChange: vi.fn(),
	urgent: false,
	onUrgentChange: vi.fn(),
	onKeyDown: vi.fn(),
	onSend: vi.fn(),
	isSending: false,
	lockedReason: null,
}

const SOURCES = {
	pois: [
		{ id: id(1), name: 'Citerne de Laval', icon: 'Droplets', lat: 44.6824, lon: 5.4513 },
		{ id: id(2), name: 'Abri de Valcroissant', icon: 'House', lat: 44.73, lon: 5.4 },
	],
	assets: [
		{
			...{ id: id(3), name: '4x4 Laval', icon: 'Car', paused: false },
			position: { lat: 44.68, lon: 5.45, at },
		},
		{
			...{ id: id(4), name: 'Patrouille Romeyer', icon: null, paused: true },
			position: { lat: 44.6, lon: 5.3, at },
		},
	],
}
vi.mock('./use-composer-place', () => ({ usePlaceSources: () => SOURCES }))

function place(overrides: Partial<ComposerPlace> = {}): ComposerPlace {
	return {
		location: null,
		setLocation: vi.fn(),
		operationId: 'op',
		assetRows: [],
		positionByAssetId: new Map(),
		origin: null,
		...overrides,
	}
}

function renderComposer(composerPlace: ComposerPlace, draft = '') {
	const composerRef = createRef<HTMLTextAreaElement>()
	render(
		<MessagesComposer
			{...BASE_PROPS}
			draft={draft}
			composerRef={composerRef}
			place={composerPlace}
		/>,
	)
	return composerRef
}

function openPicker() {
	fireEvent.click(screen.getByRole('button', { name: 'workspace.messages.place.attach' }))
	return screen.getByRole('combobox', { name: 'workspace.messages.place.search' })
}

const POINT: MessageLocation = {
	...{ kind: 'point', id: null, name: null, icon: null },
	...{ lat: 44.6871, lon: 5.4602, positionAt: null },
}

describe('Joindre un lieu', () => {
	it('lists the POIs then the Moyens, a Moyen in Pause greyed with its reason', () => {
		renderComposer(place())
		openPicker()
		const options = screen.getAllByRole('option').map((option) => option.textContent)
		expect(options[0]).toContain('Abri de Valcroissant')
		expect(options[1]).toContain('Citerne de Laval')
		expect(options[2]).toContain('4x4 Laval')
		const paused = screen.getByRole('option', { name: /Patrouille Romeyer/ })
		expect(paused.getAttribute('aria-disabled')).toBe('true')
		expect(paused.textContent).toContain('workspace.messages.location.paused')
	})

	it('joins with the arrows and Entrée, skipping the greyed rows, then focuses the field', () => {
		const composerPlace = place()
		const composerRef = renderComposer(composerPlace)
		const search = openPicker()
		fireEvent.keyDown(search, { key: 'ArrowDown' })
		fireEvent.keyDown(search, { key: 'ArrowDown' })
		fireEvent.keyDown(search, { key: 'ArrowDown' })
		fireEvent.keyDown(search, { key: 'Enter' })
		// Third joinable row: back to the first, the Moyen in Pause is never reached.
		expect(composerPlace.setLocation).toHaveBeenCalledWith(
			expect.objectContaining({ kind: 'poi', name: 'Abri de Valcroissant' }),
		)
		expect(screen.queryByRole('combobox')).toBeNull()
		expect(document.activeElement).toBe(composerRef.current)
	})

	it('reads pasted coordinates and names their format', () => {
		const composerPlace = place()
		renderComposer(composerPlace)
		fireEvent.change(openPicker(), { target: { value: '31T 694955 4951136' } })
		const option = screen.getByRole('option')
		expect(option.textContent).toContain('44.68710, 5.4602')
		expect(option.textContent).toContain('workspace.equipes.byCoordinates.formats.utm')
		fireEvent.click(option)
		expect(composerPlace.setLocation).toHaveBeenCalledWith(
			expect.objectContaining({ kind: 'point' }),
		)
	})

	it('says when nothing matches', () => {
		renderComposer(place())
		fireEvent.change(openPicker(), { target: { value: '44.68 / 545' } })
		expect(screen.getByText('workspace.messages.place.none')).not.toBeNull()
	})

	it('offers « Choisir sur la carte » only when a map can answer', () => {
		const pickOnMap = vi.fn()
		renderComposer(place({ pickOnMap }))
		openPicker()
		fireEvent.click(screen.getByRole('button', { name: 'workspace.messages.place.pickOnMap' }))
		expect(pickOnMap).toHaveBeenCalled()
		expect(screen.queryByRole('combobox')).toBeNull()
	})

	it('shows the chosen place above the field, removed by its cross', () => {
		const composerPlace = place({ location: POINT })
		renderComposer(composerPlace)
		expect(screen.getByText('44.68710, 5.46020')).not.toBeNull()
		fireEvent.click(screen.getByRole('button', { name: 'workspace.messages.place.remove' }))
		expect(composerPlace.setLocation).toHaveBeenCalledWith(null)
	})

	it('sends a place without text', () => {
		renderComposer(place({ location: POINT }))
		const send = screen.getByRole('button', { name: 'workspace.messages.send' })
		expect(send.hasAttribute('disabled')).toBe(false)
	})
})

describe('Joindre un lieu, closing', () => {
	it('closes on Échap without choosing', () => {
		const composerPlace = place()
		renderComposer(composerPlace)
		fireEvent.keyDown(openPicker(), { key: 'Escape' })
		expect(screen.queryByRole('combobox')).toBeNull()
		expect(composerPlace.setLocation).not.toHaveBeenCalled()
	})
})
