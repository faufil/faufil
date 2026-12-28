import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { AssetRow } from './dialogs'
import type { MessageRow } from './messages-row-types'
import { MessagesTranscript } from './messages-transcript'

const ALL_TARGET = {
	targetType: 'operation' as const,
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: null,
}

function message(overrides: Partial<MessageRow> & { id: string }): MessageRow {
	return {
		operationId: 'op-1',
		targetType: 'operation',
		targetOrganizationId: null,
		targetTeamId: null,
		targetAssetId: null,
		authorOrganizationId: 'org-1',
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

describe('MessagesTranscript', () => {
	it('shows the empty state when there is nothing to show', () => {
		render(<MessagesTranscript {...BASE_PROPS} messages={[]} />)
		expect(screen.getByText('workspace.messages.empty')).not.toBeNull()
	})

	it('renders a day divider and the message text', () => {
		render(<MessagesTranscript {...BASE_PROPS} messages={[message({ id: 'm1' })]} />)
		expect(screen.getByText('RAS')).not.toBeNull()
	})

	it('renders a field group header once for consecutive messages from the same author, not per bubble', () => {
		render(
			<MessagesTranscript
				{...BASE_PROPS}
				messages={[
					message({
						id: 'm1',
						authorId: 'u2',
						authorName: 'Mike',
						isDescending: false,
						text: 'Premier',
						createdAt: '2026-08-30T10:00:00.000Z',
					}),
					message({
						id: 'm2',
						authorId: 'u2',
						authorName: 'Mike',
						isDescending: false,
						text: 'Second',
						createdAt: '2026-08-30T10:01:00.000Z',
					}),
				]}
			/>,
		)
		expect(screen.getByText('Premier')).not.toBeNull()
		expect(screen.getByText('Second')).not.toBeNull()
		expect(screen.getAllByText('Mike')).toHaveLength(1)
	})

	it('shows neither a header nor an avatar for a PC/operator group', () => {
		render(
			<MessagesTranscript
				{...BASE_PROPS}
				messages={[
					message({ id: 'm1', authorId: 'me', authorName: 'Claire Roux', isDescending: true }),
				]}
			/>,
		)
		expect(screen.queryByText('Claire Roux')).toBeNull()
	})

	// The bug this reshape fixes: a Moyen named after its sole crew
	// member used to render "Mike · Mike".
	it('does not repeat the Moyen name when it equals the author name', () => {
		render(
			<MessagesTranscript
				{...BASE_PROPS}
				assets={[{ id: 'asset-1', name: 'Mike' } as AssetRow]}
				messages={[
					message({
						id: 'm1',
						authorId: 'u2',
						authorName: 'Mike',
						authorAssetId: 'asset-1',
						isDescending: false,
					}),
				]}
			/>,
		)
		expect(screen.getAllByText('Mike')).toHaveLength(1)
	})

	it('renders a pending send and wires its retry callback', () => {
		const onRetryPendingSend = vi.fn()
		render(
			<MessagesTranscript
				{...BASE_PROPS}
				messages={[]}
				onRetryPendingSend={onRetryPendingSend}
				pendingSends={[
					{
						localId: 'p1',
						target: ALL_TARGET,
						text: 'en cours',
						urgent: false,
						quote: null,
						files: [],
						uploadedIds: [],
						progress: null,
						createdAt: '2026-08-30T10:00:00.000Z',
						status: 'failed',
					},
				]}
			/>,
		)
		expect(screen.getByText('en cours')).not.toBeNull()
		fireEvent.click(screen.getByText('workspace.messages.sendState.retry'))
		expect(onRetryPendingSend).toHaveBeenCalledWith('p1')
	})

	it('shows the quoted text when replyToMessageId resolves via messageById', () => {
		const quoted = message({ id: 'q1', text: 'Message original' })
		render(
			<MessagesTranscript
				{...BASE_PROPS}
				messageById={new Map([['q1', quoted]])}
				messages={[message({ id: 'm1', text: 'Réponse', replyToMessageId: 'q1' })]}
			/>,
		)
		expect(screen.getByText(/Message original/)).not.toBeNull()
	})

	it('shows the quote-unavailable fallback when the reply target cannot be resolved', () => {
		render(
			<MessagesTranscript
				{...BASE_PROPS}
				messages={[message({ id: 'm1', replyToMessageId: 'gone' })]}
			/>,
		)
		expect(screen.getByText('workspace.messages.quoteUnavailable')).not.toBeNull()
	})
})
