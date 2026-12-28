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

describe('MessagesComposer', () => {
	it('shows « Lecture seule » instead of the field, with the reason kept for the tooltip', () => {
		render(<MessagesComposer {...BASE_PROPS} lockedReason="observer" />)
		expect(screen.getByText('workspace.messages.readOnly')).not.toBeNull()
		expect(screen.queryByText('workspace.messages.locked.observer')).toBeNull()
		expect(screen.queryByRole('textbox')).toBeNull()
	})

	it('names the fil in the placeholder', () => {
		render(<MessagesComposer {...BASE_PROPS} />)
		expect(screen.getByPlaceholderText('workspace.messages.composerPlaceholder')).not.toBeNull()
	})

	it('disables Send when the draft is blank', () => {
		render(<MessagesComposer {...BASE_PROPS} draft="   " />)
		const button = screen.getByRole('button', { name: 'workspace.messages.send' })
		expect(button.hasAttribute('disabled')).toBe(true)
	})

	it('enables Send once the draft has content', () => {
		render(<MessagesComposer {...BASE_PROPS} draft="RAS" />)
		const button = screen.getByRole('button', { name: 'workspace.messages.send' })
		expect(button.hasAttribute('disabled')).toBe(false)
	})

	it('toggles urgent when the pressed-state button is clicked', () => {
		const onUrgentChange = vi.fn()
		render(<MessagesComposer {...BASE_PROPS} onUrgentChange={onUrgentChange} />)
		fireEvent.click(screen.getByText('workspace.messages.urgent'))
		expect(onUrgentChange).toHaveBeenCalledWith(true)
	})

	it('reflects the urgent state via aria-pressed', () => {
		render(<MessagesComposer {...BASE_PROPS} urgent />)
		const button = screen.getByText('workspace.messages.urgent').closest('button')
		expect(button?.getAttribute('aria-pressed')).toBe('true')
	})

	// One control for Urgent, never a button plus a switch.
	it('has a single Urgent control, not a duplicate switch', () => {
		render(<MessagesComposer {...BASE_PROPS} />)
		expect(screen.queryByRole('switch')).toBeNull()
		expect(screen.getAllByText('workspace.messages.urgent')).toHaveLength(1)
	})
})
