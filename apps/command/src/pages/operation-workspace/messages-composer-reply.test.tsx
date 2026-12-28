import { fireEvent, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { MessagesComposer } from './messages-composer'

const BASE_PROPS = {
	composerRef: createRef<HTMLTextAreaElement>(),
	threadLabel: 'Alpha 2',
	draft: '',
	onDraftChange: vi.fn(),
	urgent: false,
	onUrgentChange: vi.fn(),
	onKeyDown: vi.fn(),
	onSend: vi.fn(),
	isSending: false,
	lockedReason: null,
}

const QUOTE = { id: 'm1', author: 'Log · Robert', text: 'On fait demi-tour ?' }

// The quoted message above the field, and Échap to drop it.
describe('MessagesComposer, reply', () => {
	it('keeps one line: no recipient line nor keyboard hint under the field', () => {
		render(<MessagesComposer {...BASE_PROPS} />)
		expect(screen.queryByText('workspace.messages.recipientLine')).toBeNull()
		expect(screen.queryByText('workspace.messages.sendHint')).toBeNull()
	})

	it('shows the quoted message above the field, with a cross that drops it', () => {
		const onCancelReply = vi.fn()
		render(<MessagesComposer {...BASE_PROPS} replyTo={QUOTE} onCancelReply={onCancelReply} />)
		expect(screen.getByText('Log · Robert')).not.toBeNull()
		expect(screen.getByText('On fait demi-tour ?')).not.toBeNull()
		fireEvent.click(screen.getByRole('button', { name: 'workspace.messages.cancelReply' }))
		expect(onCancelReply).toHaveBeenCalledOnce()
	})

	it('Échap drops the quote without touching the text', () => {
		const onCancelReply = vi.fn()
		const onDraftChange = vi.fn()
		const onKeyDown = vi.fn()
		render(
			<MessagesComposer
				{...BASE_PROPS}
				draft="Oui"
				replyTo={QUOTE}
				onCancelReply={onCancelReply}
				onDraftChange={onDraftChange}
				onKeyDown={onKeyDown}
			/>,
		)
		fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' })
		expect(onCancelReply).toHaveBeenCalledOnce()
		expect(onDraftChange).not.toHaveBeenCalled()
		expect(onKeyDown).not.toHaveBeenCalled()
	})

	it('passes Échap through when nothing is quoted', () => {
		const onKeyDown = vi.fn()
		render(<MessagesComposer {...BASE_PROPS} onKeyDown={onKeyDown} />)
		fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' })
		expect(onKeyDown).toHaveBeenCalledOnce()
	})
})
