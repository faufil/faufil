import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { AssetRow } from './dialogs'
import { quoteForReply } from './message-reply'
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
		authorId: 'me',
		authorName: 'Claire Roux',
		isDescending: true,
		text: 'RAS',
		createdAt: '2026-08-30T10:00:00.000Z',
		...overrides,
	} as MessageRow
}

const FROM_LOG = message({
	id: 'm2',
	authorId: 'u2',
	authorName: 'Robert',
	authorAssetId: 'asset-1',
	isDescending: false,
	text: 'On fait demi-tour ?',
	lat: 45.76,
	lon: 4.85,
	capturedAt: '2026-08-30T10:01:00.000Z',
	createdAt: '2026-08-30T10:01:00.000Z',
})

const BASE_PROPS = {
	target: ALL_TARGET,
	unreadCount: 0,
	pendingSends: [],
	currentUserId: 'me',
	messageById: new Map<string, MessageRow>(),
	threads: [],
	assets: [{ id: 'asset-1', name: 'Log' } as AssetRow],
	canShowReceipts: false,
	onRetryPendingSend: vi.fn(),
}

describe('MessagesTranscript, Répondre', () => {
	it('offers « Répondre » on a received message only, and hands it the message', () => {
		const onReply = vi.fn()
		render(
			<MessagesTranscript
				{...BASE_PROPS}
				messages={[message({ id: 'm1', text: 'Ça va ?' }), FROM_LOG]}
				onReply={onReply}
				onShowOnMap={vi.fn()}
			/>,
		)
		const replies = screen.getAllByRole('button', { name: 'workspace.messages.reply' })
		expect(replies).toHaveLength(1)
		fireEvent.click(replies[0] as HTMLElement)
		expect(onReply).toHaveBeenCalledWith(FROM_LOG)
	})

	it('offers « Voir sur la carte » on a received message with a position', () => {
		const onShowOnMap = vi.fn()
		render(
			<MessagesTranscript
				{...BASE_PROPS}
				messages={[FROM_LOG, message({ ...FROM_LOG, id: 'm3', lat: null, lon: null, text: 'Bis' })]}
				onReply={vi.fn()}
				onShowOnMap={onShowOnMap}
			/>,
		)
		const show = screen.getAllByRole('button', { name: 'workspace.messages.showOnMap' })
		expect(show).toHaveLength(1)
		fireEvent.click(show[0] as HTMLElement)
		expect(onShowOnMap).toHaveBeenCalledWith(FROM_LOG)
	})

	it('offers no « Répondre » when the caller cannot write', () => {
		render(<MessagesTranscript {...BASE_PROPS} messages={[FROM_LOG]} />)
		expect(screen.queryByRole('button', { name: 'workspace.messages.reply' })).toBeNull()
	})
})

describe('quoteForReply', () => {
	it('names the Moyen, then the person, for a field message', () => {
		expect(quoteForReply(FROM_LOG, new Map([['asset-1', 'Log']]))).toEqual({
			id: 'm2',
			author: 'Log · Robert',
			text: 'On fait demi-tour ?',
		})
	})

	it('names the person alone for a Coordination message', () => {
		const fromPc = message({ id: 'm4', authorId: 'u3', authorName: 'Marie' })
		expect(quoteForReply(fromPc, new Map()).author).toBe('Marie')
	})
})
