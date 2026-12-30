import { fireEvent, render, screen } from '@testing-library/react'
import { useRef, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'

import type { MentionCandidate } from '@faufil/domain'
import { useMessageDrafts } from './message-drafts'
import { MessagesComposer } from './messages-composer'
import type { ThreadTarget } from './messages-panel-helpers'
import { useMessageComposer } from './use-message-composer'
import type { OutgoingMessage } from './use-pending-sends'

const DRONE = '11111111-1111-4111-8111-111111111111'
const CANDIDATES: MentionCandidate[] = [
	{ id: DRONE, name: 'Drone de veille', teamName: 'Guets' },
	{ id: 'p', name: 'Patrouille Valcroissant', teamName: 'Patrouilles' },
	{ id: 'v', name: 'VTT de liaison', teamName: 'Véhicules' },
	{ id: 'x', name: 'Ambulance', teamName: null },
]

const ALL: ThreadTarget = {
	targetType: 'operation',
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: null,
}
const ALPHA: ThreadTarget = { ...ALL, targetType: 'asset', targetAssetId: 'alpha' }

// Wired like the Messages panel: the draft store, the composer hook, the real field.
function Harness({ onSend }: { onSend: (message: OutgoingMessage) => void }) {
	const drafts = useMessageDrafts()
	const [target, setTarget] = useState(ALPHA)
	const composerRef = useRef<HTMLTextAreaElement>(null)
	const composer = useMessageComposer({
		drafts,
		target,
		canSend: true,
		composerRef,
		assetNameById: new Map(),
		sendMessage: (_target, message) => onSend(message),
	})
	const { threadDraft } = composer
	return (
		<>
			<button type="button" onClick={() => setTarget(target === ALPHA ? ALL : ALPHA)}>
				switch
			</button>
			<MessagesComposer
				composerRef={composerRef}
				threadLabel="Alpha"
				draft={threadDraft.text}
				onDraftChange={threadDraft.setText}
				mentions={threadDraft.mentions}
				mentionCandidates={CANDIDATES}
				urgent={false}
				onUrgentChange={() => {}}
				onKeyDown={composer.handleKeyDown}
				onSend={composer.send}
				isSending={false}
				lockedReason={null}
			/>
		</>
	)
}

function setup() {
	const onSend = vi.fn<(message: OutgoingMessage) => void>()
	render(<Harness onSend={onSend} />)
	const field = screen.getByRole('combobox') as HTMLTextAreaElement
	const type = (value: string) => {
		fireEvent.change(field, { target: { value } })
		fireEvent.select(field)
	}
	return { onSend, field, type }
}

const options = () => screen.queryAllByRole('option').map((option) => option.textContent)

describe('mentioning a Moyen in the composer', () => {
	it('lists the Moyens matching the start of a word, with their Équipe', () => {
		const { field, type } = setup()
		type('Rejoignez @v')
		expect(screen.getByRole('listbox')).not.toBeNull()
		expect(options()).toEqual([
			'Drone de veilleGuets',
			'Patrouille ValcroissantPatrouilles',
			'VTT de liaisonVéhicules',
		])
		expect(field.getAttribute('aria-expanded')).toBe('true')
		expect(field.getAttribute('aria-activedescendant')).toBe(
			screen.getAllByRole('option')[0].getAttribute('id'),
		)
	})

	it('opens nothing for an e-mail address', () => {
		const { type } = setup()
		type('jean@ex')
		expect(screen.queryByRole('listbox')).toBeNull()
	})

	it('chooses with the arrows and Entrée, and sends the name with its mention', () => {
		const { field, type, onSend } = setup()
		type('Rejoignez @v')
		fireEvent.keyDown(field, { key: 'ArrowDown' })
		fireEvent.keyDown(field, { key: 'ArrowUp' })
		fireEvent.keyDown(field, { key: 'Enter' })
		expect(onSend).not.toHaveBeenCalled()
		expect(field.value).toBe('Rejoignez @Drone de veille ')
		expect(screen.queryByRole('listbox')).toBeNull()
		fireEvent.keyDown(field, { key: 'Enter' })
		expect(onSend).toHaveBeenCalledWith(
			expect.objectContaining({
				text: 'Rejoignez @Drone de veille',
				mentions: [{ assetId: DRONE, start: 10, length: 16 }],
			}),
		)
	})

	it('chooses with a click', () => {
		const { field, type } = setup()
		type('@amb')
		fireEvent.click(screen.getByRole('option', { name: /Ambulance/ }))
		expect(field.value).toBe('@Ambulance ')
	})

	it('closes the list with Échap and leaves the text', () => {
		const { field, type } = setup()
		type('Rejoignez @v')
		fireEvent.keyDown(field, { key: 'Escape' })
		expect(screen.queryByRole('listbox')).toBeNull()
		expect(field.value).toBe('Rejoignez @v')
	})

	it('removes the whole name with Retour arrière at its end', () => {
		const { field, type } = setup()
		type('@amb')
		fireEvent.click(screen.getByRole('option', { name: /Ambulance/ }))
		field.setSelectionRange(10, 10)
		fireEvent.keyDown(field, { key: 'Backspace' })
		expect(field.value).toBe(' ')
	})

	it('gives a changed name back to ordinary text', () => {
		const { field, type, onSend } = setup()
		type('@amb')
		fireEvent.click(screen.getByRole('option', { name: /Ambulance/ }))
		type('@Ambulace ')
		fireEvent.keyDown(field, { key: 'Enter' })
		expect(onSend).toHaveBeenCalledWith(expect.objectContaining({ mentions: [] }))
	})

	it('keeps the mentions in the draft when the fil changes', () => {
		const { type, onSend } = setup()
		type('@amb')
		fireEvent.click(screen.getByRole('option', { name: /Ambulance/ }))
		fireEvent.click(screen.getByText('switch'))
		expect((screen.getByRole('combobox') as HTMLTextAreaElement).value).toBe('')
		fireEvent.click(screen.getByText('switch'))
		const field = screen.getByRole('combobox')
		fireEvent.keyDown(field, { key: 'Enter' })
		expect(onSend).toHaveBeenCalledWith(
			expect.objectContaining({ mentions: [{ assetId: 'x', start: 0, length: 10 }] }),
		)
	})

	it('draws the chosen name as a pill under the field', () => {
		const { type } = setup()
		type('Va @amb')
		fireEvent.click(screen.getByRole('option', { name: /Ambulance/ }))
		const pill = screen.getByText('@Ambulance', { selector: '[data-mention-backdrop] span' })
		expect(pill.className).toContain('bg-primary')
	})
})
