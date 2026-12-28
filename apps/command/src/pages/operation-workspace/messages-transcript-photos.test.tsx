import { render, screen } from '@testing-library/react'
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

const ASSETS: Array<AssetRow> = [{ id: 'asset-1', name: 'Alpha 2' } as AssetRow]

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

describe('MessagesTranscript, who wrote', () => {
	// The person first, with their photo, then the Moyen and the time.
	const fieldMessage = message({
		id: 'm1',
		authorId: 'u2',
		authorName: 'Mike',
		authorImage: 'https://api.example/uploads/mike.jpg',
		authorAssetId: 'asset-1',
		isDescending: false,
	})
	const header = (container: HTMLElement) =>
		container.querySelector('[data-message-id="m1"]')?.parentElement?.firstElementChild?.textContent

	it('opens a field group of the whole Opération with the person in bold, the Moyen, the time', () => {
		const { container } = render(
			<MessagesTranscript {...BASE_PROPS} assets={ASSETS} messages={[fieldMessage]} />,
		)
		expect(screen.getByText('Mike').className).toContain('font-semibold')
		expect(header(container)).toMatch(/^Mike · Alpha 2 · \d{2}:\d{2}/)
		expect(screen.getByTestId('person-avatar')).toBeTruthy()
		expect(screen.queryByTestId('asset-avatar')).toBeNull()
	})

	it('names the Moyen in a Team fil too', () => {
		const { container } = render(
			<MessagesTranscript
				{...BASE_PROPS}
				target={{ ...ALL_TARGET, targetType: 'team', targetTeamId: 'team-1' }}
				assets={ASSETS}
				messages={[fieldMessage]}
			/>,
		)
		expect(header(container)).toMatch(/^Mike · Alpha 2 · \d{2}:\d{2}/)
	})

	it('leaves the Moyen out in its own fil, whose header already names it', () => {
		const { container } = render(
			<MessagesTranscript
				{...BASE_PROPS}
				target={{ ...ALL_TARGET, targetType: 'asset', targetAssetId: 'asset-1' }}
				assets={ASSETS}
				messages={[fieldMessage]}
			/>,
		)
		expect(header(container)).toMatch(/^Mike · \d{2}:\d{2}/)
		expect(container.textContent).not.toContain('Alpha 2')
	})

	it('puts another Coordination member’s photo before their name, under the bubble', () => {
		render(
			<MessagesTranscript
				{...BASE_PROPS}
				messages={[message({ id: 'm1', authorId: 'u3', authorName: 'Bastien Oller' })]}
			/>,
		)
		const avatar = screen.getByTestId('person-avatar')
		expect(avatar.className).toContain('size-5')
		expect(avatar.nextElementSibling?.textContent).toMatch(/^Bastien Oller · /)
	})
})

describe('MessagesTranscript, anonymized field author', () => {
	it('shows the Moyen’s icon, not an empty circle', () => {
		render(
			<MessagesTranscript
				{...BASE_PROPS}
				messages={[
					message({
						id: 'm1',
						authorId: null,
						authorName: null,
						authorAssetId: 'asset-1',
						isDescending: false,
					}),
				]}
			/>,
		)
		expect(screen.getByTestId('asset-avatar')).toBeTruthy()
		expect(screen.queryByTestId('person-avatar')).toBeNull()
	})
})
