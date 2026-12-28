import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { createRef } from 'react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { useMessageDrafts, useThreadDraft } from './message-drafts'
import { MessagesComposer } from './messages-composer'
import { useFileDrop } from './messages-composer-files'
import type { ThreadTarget } from './messages-panel-helpers'
import { useMessagesSending } from './use-messages-sending'

const upload = vi.hoisted(() => vi.fn())
vi.mock('@/lib/message-attachment-api', () => ({
	uploadMessageAttachment: upload,
	messageAttachmentUrl: (id: string) => `/files/${id}`,
}))

const ALL: ThreadTarget = {
	targetType: 'operation',
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: null,
}
const TWINGO: ThreadTarget = { ...ALL, targetType: 'asset', targetAssetId: 'asset-1' }

beforeAll(() => {
	URL.createObjectURL = vi.fn(() => 'blob:preview')
	URL.revokeObjectURL = vi.fn()
})

function files() {
	return [
		new File(['a'], 'barrage.png', { type: 'image/png' }),
		new File(['b'], 'Plan de circulation.pdf', { type: 'application/pdf' }),
		new File(['c'], 'parking.mov', { type: 'video/quicktime' }),
	]
}

// The composer as the panel wires it: the fil's draft, and a drop on the conversation.
function Harness() {
	const drafts = useMessageDrafts()
	const draft = useThreadDraft(drafts, ALL)
	const drop = useFileDrop(draft.addFiles)
	return (
		<div data-testid="conversation" {...drop.handlers}>
			<MessagesComposer
				composerRef={createRef()}
				threadLabel="toute l'Opération"
				draft={draft.text}
				onDraftChange={draft.setText}
				urgent={false}
				onUrgentChange={vi.fn()}
				onKeyDown={vi.fn()}
				onSend={vi.fn()}
				isSending={false}
				lockedReason={null}
				attachments={{ ...draft, isDropTarget: drop.isOver }}
			/>
		</div>
	)
}

function readyNames() {
	const list = screen.getByRole('list', { name: 'workspace.messages.files.ready' })
	return [...list.querySelectorAll('li')].map(
		(item) => item.textContent || item.querySelector('img')?.alt,
	)
}

function expectSameResult() {
	expect(readyNames()).toEqual(['barrage.png', 'Plan de circulation.pdf'])
	expect(screen.getByRole('alert').textContent).toContain('parking.mov')
	expect(screen.getByRole('alert').textContent).toContain('workspace.messages.files.refused.type')
	// With files only, the send button is live.
	const send = screen.getByRole('button', { name: 'workspace.messages.send' }) as HTMLButtonElement
	expect(send.disabled).toBe(false)
}

describe('MessagesComposer, joining files', () => {
	it('the paperclip', () => {
		render(<Harness />)
		fireEvent.change(screen.getByTestId('composer-file-input'), { target: { files: files() } })
		expectSameResult()
	})

	it('a drop on the conversation, announced by « Déposez pour joindre »', () => {
		render(<Harness />)
		const conversation = screen.getByTestId('conversation')
		const dataTransfer = { types: ['Files'], files: files() }
		fireEvent.dragEnter(conversation, { dataTransfer })
		expect(screen.getByText('workspace.messages.files.dropHere')).toBeTruthy()
		fireEvent.drop(conversation, { dataTransfer })
		expectSameResult()
	})

	it('a paste in the field', () => {
		render(<Harness />)
		fireEvent.paste(screen.getByRole('textbox'), { clipboardData: { files: files() } })
		expectSameResult()
	})

	it('a file is dropped from the list with its cross, a refusal with its own', () => {
		render(<Harness />)
		fireEvent.paste(screen.getByRole('textbox'), { clipboardData: { files: files() } })
		const [removeImage] = screen.getAllByRole('button', { name: 'workspace.messages.files.remove' })
		fireEvent.click(removeImage as HTMLElement)
		fireEvent.click(screen.getByRole('button', { name: 'workspace.messages.files.dismiss' }))
		expect(readyNames()).toEqual(['Plan de circulation.pdf'])
		expect(screen.getByRole('alert').textContent).toBe('')
	})
})

describe('useMessagesSending, changing fil during a send', () => {
	it('the Message goes to the fil it was written in', async () => {
		let finishUpload!: () => void
		upload.mockImplementation(
			() =>
				new Promise<void>((resolve) => {
					finishUpload = resolve
				}),
		)
		const sendAsync = vi.fn().mockResolvedValue(undefined)
		const { result, rerender } = renderHook(
			({ target }) => {
				const drafts = useMessageDrafts()
				return useMessagesSending({
					operationId: 'op',
					drafts,
					target,
					canWrite: true,
					composerRef: createRef(),
					assets: [],
					sendAsync,
					onSent: vi.fn(),
				})
			},
			{ initialProps: { target: TWINGO } },
		)
		act(() => result.current.composer.threadDraft.addFiles([files()[0] as File]))
		act(() => result.current.composer.send())
		await waitFor(() => expect(upload).toHaveBeenCalled())

		rerender({ target: ALL })
		await act(async () => finishUpload())
		await waitFor(() => expect(sendAsync).toHaveBeenCalled())
		expect(sendAsync.mock.calls[0]?.[0]).toMatchObject({
			targetType: 'asset',
			targetAssetId: 'asset-1',
		})
		expect(upload.mock.calls[0]?.[0].target).toMatchObject({ targetAssetId: 'asset-1' })
	})
})
