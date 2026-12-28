import { render, screen } from '@testing-library/react'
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
	isBroadcastThread: false,
	onKeyDown: vi.fn(),
	onSend: vi.fn(),
	isSending: false,
	lockedReason: null,
}

// Only the Opération-wide fil, and only once there is something to send.
describe('MessagesComposer send button label', () => {
	it('names the send button « À tous » in the broadcast fil once there is text', () => {
		render(<MessagesComposer {...BASE_PROPS} isBroadcastThread draft="RAS" />)
		expect(screen.getByText('workspace.messages.sendToAll')).not.toBeNull()
		expect(screen.getByLabelText('workspace.messages.sendToAllLabel')).not.toBeNull()
	})

	it('keeps « Envoyer » in the broadcast fil while the draft is empty', () => {
		render(<MessagesComposer {...BASE_PROPS} isBroadcastThread />)
		expect(screen.getByRole('button', { name: 'workspace.messages.send' })).not.toBeNull()
		expect(screen.queryByText('workspace.messages.sendToAll')).toBeNull()
	})

	it('keeps « Envoyer » in any other fil', () => {
		render(<MessagesComposer {...BASE_PROPS} draft="RAS" />)
		expect(screen.getByRole('button', { name: 'workspace.messages.send' })).not.toBeNull()
		expect(screen.queryByText('workspace.messages.sendToAll')).toBeNull()
	})
})
