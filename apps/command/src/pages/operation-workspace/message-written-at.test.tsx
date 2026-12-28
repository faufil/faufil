import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { MessageBubble } from './message-bubble'
import { MessageMapBubble } from './message-map-bubble'
import { formatMessageTime } from './messages-panel-helpers'
import type { MessageRow } from './messages-row-types'

// No I18nextProvider here: `i18n.language` is undefined, so the runtime's locale applies.
const RUNTIME_LOCALE = Intl.DateTimeFormat().resolvedOptions().locale

// A field message received at 17:31 and written earlier.
const RECEIVED_AT = '2026-08-30T17:31:00.000Z'

function late(writtenAt: string | null, extra: Partial<MessageRow> = {}): MessageRow {
	return {
		id: 'm1',
		text: 'RAS secteur nord',
		authorId: 'u1',
		authorName: 'Robert',
		isDescending: false,
		urgent: false,
		replyToMessageId: null,
		lat: null,
		lon: null,
		capturedAt: null,
		createdAt: RECEIVED_AT,
		writtenAt,
		attachments: [],
		...extra,
	} as unknown as MessageRow
}

// canShowReceipt=false avoids the receipts' own tRPC query.
function renderBubble(message: MessageRow) {
	return render(
		<MessageBubble
			kind="sent"
			message={message}
			quote={undefined}
			onQuoteClick={vi.fn()}
			canShowReceipt={false}
			selectedTargetType="asset"
			authorLabel={null}
			showMeta
		/>,
	)
}

describe('MessageBubble: writing time of a late message', () => {
	it('adds « Écrit à » after 3 hours, with both times in a tooltip opened by keyboard', async () => {
		renderBubble(late('2026-08-30T14:31:00.000Z'))
		const trigger = screen.getByText(/workspace\.messages\.writtenAt/)
		expect(trigger.getAttribute('tabindex')).toBe('0')
		fireEvent.focus(trigger)
		const tooltip = await screen.findByRole('tooltip')
		expect(tooltip.textContent).toContain('workspace.messages.writtenAt')
		expect(tooltip.textContent).toContain('workspace.messages.receivedAt')
	})

	it('adds nothing at 1 min 59 s, and the mention at 2 minutes', () => {
		const { unmount } = renderBubble(late('2026-08-30T17:29:01.000Z'))
		expect(screen.queryByText(/writtenAt/)).toBeNull()
		unmount()
		renderBubble(late('2026-08-30T17:29:00.000Z'))
		expect(screen.getByText(/workspace\.messages\.writtenAt/)).not.toBeNull()
	})

	it('never adds it to a message written on the PC', () => {
		renderBubble(late(null, { isDescending: true }))
		expect(screen.queryByText(/writtenAt/)).toBeNull()
	})

	it('compares the position with the writing, not the arrival', () => {
		const positioned = { lat: 45.76, lon: 4.85, capturedAt: '2026-08-30T14:30:00.000Z' }
		renderBubble(late('2026-08-30T14:31:00.000Z', positioned))
		expect(screen.queryByText(/positionCapturedAt/)).toBeNull()
	})
})

describe('MessageMapBubble: writing time of a late message', () => {
	it('says when it was written, and compares the position with it', () => {
		render(
			<MessageMapBubble
				message={{
					id: 'm1',
					text: 'RAS',
					urgent: false,
					createdAt: RECEIVED_AT,
					writtenAt: '2026-08-30T14:31:00.000Z',
					capturedAt: '2026-08-30T14:30:00.000Z',
				}}
				assetName="Twingo"
				placement="anchored"
				othersCount={0}
				cycle={1}
				elapsedMs={0}
				held={false}
				onHold={vi.fn()}
				onRelease={vi.fn()}
				onClose={vi.fn()}
			/>,
		)
		const time = formatMessageTime(RECEIVED_AT, RUNTIME_LOCALE)
		expect(screen.getByText(`${time} · workspace.messages.writtenAt`)).not.toBeNull()
		expect(screen.queryByText(/positionCapturedAt/)).toBeNull()
	})
})
