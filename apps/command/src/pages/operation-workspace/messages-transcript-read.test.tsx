import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { MessageRow } from './messages-row-types'
import { MessagesTranscript } from './messages-transcript'

// The read side of the conversation: who wrote what, the "Nouveaux
// messages" separator, the "N nouveaux" button, and the log role.

const ALL_TARGET = {
	targetType: 'operation' as const,
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: null,
}

function message(overrides: Partial<MessageRow> & { id: string }): MessageRow {
	return {
		targetType: 'operation',
		targetOrganizationId: null,
		targetTeamId: null,
		targetAssetId: null,
		urgent: false,
		replyToMessageId: null,
		lat: null,
		lon: null,
		capturedAt: null,
		authorAssetId: null,
		authorId: 'u1',
		authorName: 'Claire Roux',
		isDescending: true,
		text: 'RAS',
		createdAt: '2026-08-30T10:00:00.000Z',
		...overrides,
	} as MessageRow
}

const BASE_PROPS = {
	target: ALL_TARGET,
	unreadCount: 0,
	pendingSends: [],
	currentUserId: 'me',
	messageById: new Map<string, MessageRow>(),
	threads: [],
	assets: [],
	canShowReceipts: false,
	onRetryPendingSend: vi.fn(),
}

describe('MessagesTranscript, read side', () => {
	it("repeats another operator's name on every bubble of a Coordination group", () => {
		render(
			<MessagesTranscript
				{...BASE_PROPS}
				messages={[
					message({ id: 'm1', authorId: 'u3', authorName: 'Marie', text: 'Premier' }),
					message({
						id: 'm2',
						authorId: 'u3',
						authorName: 'Marie',
						text: 'Second',
						createdAt: '2026-08-30T10:01:00.000Z',
					}),
				]}
			/>,
		)
		expect(screen.getAllByText(/^Marie · /)).toHaveLength(2)
	})

	it("shows no name on the caller's own messages", () => {
		const { container } = render(
			<MessagesTranscript {...BASE_PROPS} messages={[message({ id: 'm1', authorId: 'me' })]} />,
		)
		expect(container.textContent).not.toContain('workspace.messages.you')
		expect(container.textContent).not.toContain('Claire Roux')
	})

	it('announces the conversation as a log, reachable by keyboard', () => {
		render(<MessagesTranscript {...BASE_PROPS} messages={[message({ id: 'm1' })]} />)
		expect(screen.getByRole('log').getAttribute('tabindex')).toBe('0')
	})

	describe('"Nouveaux messages"', () => {
		const fieldMessages = [
			message({ id: 'f1', authorId: 'u2', isDescending: false, text: 'Lu' }),
			message({
				id: 'f2',
				authorId: 'u2',
				isDescending: false,
				text: 'Pas lu',
				createdAt: '2026-08-30T10:05:00.000Z',
			}),
		]

		it('puts the separator above the first message unread when the fil opened', () => {
			const { container } = render(
				<MessagesTranscript {...BASE_PROPS} unreadCount={1} messages={fieldMessages} />,
			)
			const text = container.textContent ?? ''
			const separator = text.indexOf('workspace.messages.newMessagesSeparator')
			expect(separator).toBeGreaterThan(text.indexOf('Lu'))
			expect(separator).toBeLessThan(text.indexOf('Pas lu'))
		})

		it('keeps the separator once the fil has been marked read, until another fil opens', () => {
			const { rerender } = render(
				<MessagesTranscript {...BASE_PROPS} unreadCount={1} messages={fieldMessages} />,
			)
			rerender(<MessagesTranscript {...BASE_PROPS} messages={fieldMessages} />)
			expect(screen.getByText('workspace.messages.newMessagesSeparator')).not.toBeNull()

			const otherFil = { ...ALL_TARGET, targetType: 'asset' as const, targetAssetId: 'asset-1' }
			rerender(<MessagesTranscript {...BASE_PROPS} target={otherFil} messages={fieldMessages} />)
			expect(screen.queryByText('workspace.messages.newMessagesSeparator')).toBeNull()
		})

		it('places the separator once the unread count arrives after the thread opened', () => {
			const { rerender } = render(
				<MessagesTranscript {...BASE_PROPS} unreadCount={null} messages={fieldMessages} />,
			)
			expect(screen.queryByText('workspace.messages.newMessagesSeparator')).toBeNull()
			rerender(<MessagesTranscript {...BASE_PROPS} unreadCount={1} messages={fieldMessages} />)
			expect(screen.getByText('workspace.messages.newMessagesSeparator')).not.toBeNull()
		})

		it('shows no separator when nothing was unread', () => {
			render(<MessagesTranscript {...BASE_PROPS} messages={fieldMessages} />)
			expect(screen.queryByText('workspace.messages.newMessagesSeparator')).toBeNull()
		})

		function scrollUp() {
			const log = screen.getByRole('log')
			Object.defineProperty(log, 'scrollHeight', { configurable: true, value: 1000 })
			Object.defineProperty(log, 'clientHeight', { configurable: true, value: 200 })
			log.scrollTop = 0
			fireEvent.scroll(log)
		}

		it('offers "N nouveaux" for a message received while reading higher up', () => {
			const { rerender } = render(
				<MessagesTranscript {...BASE_PROPS} messages={fieldMessages.slice(0, 1)} />,
			)
			scrollUp()
			rerender(<MessagesTranscript {...BASE_PROPS} messages={fieldMessages} />)
			expect(screen.getByText('workspace.messages.newMessagesButton')).not.toBeNull()
		})

		it("doesn't count the operator's own message as new", () => {
			const first = fieldMessages.slice(0, 1)
			const { rerender } = render(<MessagesTranscript {...BASE_PROPS} messages={first} />)
			scrollUp()
			const own = message({ id: 'o1', authorId: 'me', createdAt: '2026-08-30T10:06:00.000Z' })
			rerender(<MessagesTranscript {...BASE_PROPS} messages={[...first, own]} />)
			expect(screen.queryByText('workspace.messages.newMessagesButton')).toBeNull()
			expect(screen.getByText('workspace.messages.scrollToLatest')).not.toBeNull()
		})
	})
})
