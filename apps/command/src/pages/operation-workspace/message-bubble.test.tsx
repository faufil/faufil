import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { RouterOutputs } from '@/lib/trpc'

import { MessageBubble, type MessageBubbleProps } from './message-bubble'
import type { PendingSend } from './messages-optimistic-sends'

type MessageRow = RouterOutputs['message']['list'][number]

const SENT_MESSAGE = {
	id: 'm1',
	text: 'RAS secteur nord',
	authorId: 'u1',
	authorName: 'Claire Roux',
	isDescending: true,
	urgent: false,
	replyToMessageId: null,
	lat: null,
	lon: null,
	capturedAt: null,
	createdAt: '2026-08-30T10:00:00.000Z',
} as MessageRow

// canShowReceipt=false avoids the receipts' own tRPC query.
function renderSent(overrides: Partial<Extract<MessageBubbleProps, { kind: 'sent' }>> = {}) {
	return render(
		<MessageBubble
			kind="sent"
			message={SENT_MESSAGE}
			quote={undefined}
			onQuoteClick={vi.fn()}
			canShowReceipt={false}
			selectedTargetType="asset"
			authorLabel={null}
			showMeta
			{...overrides}
		/>,
	)
}

function pending(overrides: Partial<PendingSend> = {}): PendingSend {
	return {
		localId: 'p1',
		target: {
			targetType: 'asset',
			targetOrganizationId: null,
			targetTeamId: null,
			targetAssetId: 'asset-1',
		},
		text: 'en route',
		urgent: false,
		quote: null,
		files: [],
		uploadedIds: [],
		progress: null,
		createdAt: '2026-08-30T10:00:00.000Z',
		status: 'sending',
		...overrides,
	}
}

describe('MessageBubble', () => {
	it('renders a Coordination message on the right, on a light green fill', () => {
		const { container } = renderSent()
		expect(screen.getByText('RAS secteur nord')).not.toBeNull()
		expect(container.innerHTML).toContain('items-end')
		expect(container.innerHTML).toContain('bg-primary-100')
	})

	it("shows another operator's name before the time, and no name on the caller's own", () => {
		const { container, unmount } = renderSent({ authorLabel: 'Marie' })
		expect(container.textContent).toContain('Marie · ')
		unmount()
		const own = renderSent()
		expect(own.container.textContent).not.toContain(' · ')
	})

	it('tags an urgent message with an amber "Urgent" inside the bubble, without a ring', () => {
		const { container } = renderSent({ message: { ...SENT_MESSAGE, urgent: true } })
		const tag = screen.getByText('workspace.messages.urgent')
		expect(tag.className).toContain('bg-amber-100')
		expect(tag.className).toContain('text-amber-900')
		expect(container.innerHTML).not.toContain('ring-amber')
	})

	describe('position time', () => {
		const fieldMessage = (capturedAt: string | null) =>
			({
				...SENT_MESSAGE,
				isDescending: false,
				lat: capturedAt ? 45.76 : null,
				lon: capturedAt ? 4.85 : null,
				capturedAt,
				createdAt: '2026-08-30T10:23:00.000Z',
			}) as MessageRow

		it('shows nothing when the position is exactly 5 minutes older than the message', () => {
			renderSent({ message: fieldMessage('2026-08-30T10:18:00.000Z') })
			expect(screen.queryByText(/positionCapturedAt/)).toBeNull()
		})

		it('shows "position à" past 5 minutes', () => {
			renderSent({ message: fieldMessage('2026-08-30T10:17:00.000Z') })
			expect(screen.getByText(/workspace\.messages\.positionCapturedAt/)).not.toBeNull()
		})

		it('keeps "sans position" for a field message without a position', () => {
			renderSent({ message: fieldMessage(null) })
			expect(screen.getByText(/workspace\.messages\.noPosition/)).not.toBeNull()
		})
	})

	it('puts the quote inside the bubble and brings the quoted message into view on click', () => {
		const onQuoteClick = vi.fn()
		renderSent({ quote: { id: 'q1', author: 'Vous', text: 'Ça va ?' }, onQuoteClick })
		fireEvent.click(screen.getByText('Ça va ?'))
		expect(onQuoteClick).toHaveBeenCalledWith('q1')
	})

	it('shows the quote-unavailable fallback when a reply target cannot be resolved', () => {
		renderSent({ message: { ...SENT_MESSAGE, replyToMessageId: 'gone' }, quote: null })
		expect(screen.getByText('workspace.messages.quoteUnavailable')).not.toBeNull()
	})

	it('renders a pending send as "Envoi…"', () => {
		render(<MessageBubble kind="pending" pending={pending()} onRetry={vi.fn()} />)
		expect(screen.getByText('en route')).not.toBeNull()
		expect(screen.getByText('workspace.messages.sendState.sending')).not.toBeNull()
	})

	it('keeps the urgent tag on a pending send while it is still sending', () => {
		render(<MessageBubble kind="pending" pending={pending({ urgent: true })} onRetry={vi.fn()} />)
		expect(screen.getByText('workspace.messages.urgent')).not.toBeNull()
	})

	it('drops the urgent tag on a failed send, so it never collides with the destructive red', () => {
		render(
			<MessageBubble
				kind="pending"
				pending={pending({ urgent: true, status: 'failed' })}
				onRetry={vi.fn()}
			/>,
		)
		expect(screen.queryByText('workspace.messages.urgent')).toBeNull()
	})

	it('offers a Réessayer on a failed send, calling onRetry with its localId', () => {
		const onRetry = vi.fn()
		render(
			<MessageBubble
				kind="pending"
				pending={pending({ localId: 'p2', status: 'failed' })}
				onRetry={onRetry}
			/>,
		)
		expect(screen.getByText('workspace.messages.sendState.failed')).not.toBeNull()
		fireEvent.click(screen.getByText('workspace.messages.sendState.retry'))
		expect(onRetry).toHaveBeenCalledWith('p2')
	})
})
