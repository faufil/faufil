import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { RouterOutputs } from '@/lib/trpc'

import { MessageBubble } from './message-bubble'
import type { PendingSend } from './messages-optimistic-sends'

type MessageRow = RouterOutputs['message']['list'][number]

const RECEIVED = {
	id: 'm1',
	text: 'On fait demi-tour ?',
	authorId: 'u2',
	authorName: 'Robert',
	isDescending: false,
	urgent: false,
	replyToMessageId: null,
	lat: null,
	lon: null,
	capturedAt: null,
	createdAt: '2026-08-30T10:00:00.000Z',
} as MessageRow

function renderReceived(actions: {
	onReply: (() => void) | null
	onShowOnMap: (() => void) | null
}) {
	return render(
		<MessageBubble
			kind="sent"
			message={RECEIVED}
			quote={undefined}
			onQuoteClick={vi.fn()}
			canShowReceipt={false}
			selectedTargetType="asset"
			authorLabel={null}
			showMeta
			actions={actions}
		/>,
	)
}

describe('MessageBubble actions', () => {
	it('offers « Répondre » as a named, focusable button', () => {
		const onReply = vi.fn()
		renderReceived({ onReply, onShowOnMap: null })
		const reply = screen.getByRole('button', { name: 'workspace.messages.reply' })
		reply.focus()
		expect(document.activeElement).toBe(reply)
		fireEvent.click(reply)
		expect(onReply).toHaveBeenCalledOnce()
		expect(screen.queryByRole('button', { name: 'workspace.messages.showOnMap' })).toBeNull()
	})

	it('offers « Voir sur la carte » when the message has a position', () => {
		const onShowOnMap = vi.fn()
		renderReceived({ onReply: vi.fn(), onShowOnMap })
		fireEvent.click(screen.getByRole('button', { name: 'workspace.messages.showOnMap' }))
		expect(onShowOnMap).toHaveBeenCalledOnce()
	})

	it('offers no « Répondre » to a caller who cannot write', () => {
		renderReceived({ onReply: null, onShowOnMap: null })
		expect(screen.queryByRole('button', { name: 'workspace.messages.reply' })).toBeNull()
	})

	it('a failed reply still shows its quote', () => {
		const pending: PendingSend = {
			localId: 'p1',
			target: {
				targetType: 'asset',
				targetOrganizationId: null,
				targetTeamId: null,
				targetAssetId: 'asset-1',
			},
			text: 'Oui, passez par la rue Mazenod.',
			urgent: false,
			quote: { id: 'm1', author: 'Log · Robert', text: 'On fait demi-tour ?' },
			files: [],
			uploadedIds: [],
			progress: null,
			createdAt: '2026-08-30T10:00:00.000Z',
			status: 'failed',
		}
		render(<MessageBubble kind="pending" pending={pending} onRetry={vi.fn()} />)
		expect(screen.getByText(/On fait demi-tour \?/)).not.toBeNull()
		expect(screen.getByText('workspace.messages.sendState.retry')).not.toBeNull()
	})
})
