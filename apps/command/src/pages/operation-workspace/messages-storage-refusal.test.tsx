import { act, render, renderHook, screen, waitFor } from '@testing-library/react'
import { createRef } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { MESSAGE_ATTACHMENT_ERROR } from '@faufil/domain'

import { AttachmentUploadError } from '@/lib/message-attachment-api'

import { useMessageDrafts } from './message-drafts'
import { MessagesComposer } from './messages-composer'
import { consumptionOrganizationId } from './messages-consumption-link'
import type { ThreadTarget } from './messages-panel-helpers'
import { useMessagesSending } from './use-messages-sending'

const upload = vi.hoisted(() => vi.fn())
vi.mock('@/lib/message-attachment-api', async (original) => ({
	...(await original<typeof import('@/lib/message-attachment-api')>()),
	uploadMessageAttachment: upload,
}))
// The workspace the composer sits in: who the viewer is in the owning Organisation.
const workspace = vi.hoisted(() => ({ current: null as unknown }))
vi.mock('./workspace-context', () => ({ useOptionalOperationWorkspace: () => workspace.current }))
vi.mock('@tanstack/react-router', () => ({
	Link: ({
		children,
		params,
	}: { children: React.ReactNode; params: { organizationId: string } }) => (
		<a href={`/organizations/${params.organizationId}/consumption`}>{children}</a>
	),
}))
const adminOf = (myRole: string | null) => ({
	operation: { owningOrganizationId: 'org-1' },
	organization: { myRole },
})

const TWINGO: ThreadTarget = {
	targetType: 'asset',
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: 'asset-1',
}

beforeAll(() => {
	URL.createObjectURL = vi.fn(() => 'blob:preview')
	URL.revokeObjectURL = vi.fn()
})
beforeEach(() => {
	upload.mockReset()
})

const photo = (name: string) => new File(['x'], name, { type: 'image/png' })

function setup() {
	const sendAsync = vi.fn().mockResolvedValue(undefined)
	const hook = renderHook(() => {
		const drafts = useMessageDrafts()
		return useMessagesSending({
			operationId: 'op',
			drafts,
			target: TWINGO,
			canWrite: true,
			composerRef: createRef(),
			assets: [],
			sendAsync,
			onSent: vi.fn(),
		})
	})
	return { ...hook, sendAsync }
}

const storageFull = () =>
	Promise.reject(new AttachmentUploadError(MESSAGE_ATTACHMENT_ERROR.storageLimit))

describe('Messages, a file refused for lack of space', () => {
	it('three files, one with no room left: the message comes back without it, then the two others go', async () => {
		upload.mockImplementation(({ file }: { file: File }) =>
			file.name === 'Barrage.jpg' ? storageFull() : Promise.resolve(),
		)
		const { result, sendAsync } = setup()
		const files = [photo('Pont.jpg'), photo('Barrage.jpg'), photo('Route.jpg')]
		act(() => result.current.composer.threadDraft.setText('Route coupée au pont', []))
		act(() => result.current.composer.threadDraft.addFiles(files))
		act(() => result.current.composer.send())

		// Not sent silently without its file: back in the field, with the red line.
		await waitFor(() => expect(result.current.composer.threadDraft.refused).toHaveLength(1))
		expect(sendAsync).not.toHaveBeenCalled()
		expect(result.current.pendingSends).toHaveLength(0)
		const draft = result.current.composer.threadDraft
		expect(draft.text).toBe('Route coupée au pont')
		expect(draft.files.map(({ file }) => file.name)).toEqual(['Pont.jpg', 'Route.jpg'])
		expect(draft.refused[0]).toMatchObject({ name: 'Barrage.jpg', reason: 'storage' })

		// The operator chooses to send without it.
		const keptIds = draft.files.map(({ id }) => id)
		act(() => result.current.composer.send())
		await waitFor(() => expect(sendAsync).toHaveBeenCalledTimes(1))
		expect(sendAsync.mock.calls[0]?.[0]).toMatchObject({
			text: 'Route coupée au pont',
			attachmentIds: keptIds,
		})
	})

	it('a text message goes when the trial is full', async () => {
		upload.mockImplementation(storageFull)
		const { result, sendAsync } = setup()
		act(() => result.current.composer.threadDraft.setText('Arbre sur la route', []))
		act(() => result.current.composer.send())
		await waitFor(() => expect(sendAsync).toHaveBeenCalledTimes(1))
		expect(upload).not.toHaveBeenCalled()
		expect(result.current.composer.threadDraft.refused).toHaveLength(0)
	})

	it('any other refusal still fails the send, with « Réessayer »', async () => {
		upload.mockImplementation(() => Promise.reject(new AttachmentUploadError('NETWORK')))
		const { result, sendAsync } = setup()
		act(() => result.current.composer.threadDraft.addFiles([photo('Pont.jpg')]))
		act(() => result.current.composer.send())
		await waitFor(() => expect(result.current.pendingSends[0]?.status).toBe('failed'))
		expect(sendAsync).not.toHaveBeenCalled()
		expect(result.current.composer.threadDraft.refused).toHaveLength(0)
	})
})

function Composer({ reason = 'storage' }: { reason?: 'storage' | 'type' }) {
	return (
		<MessagesComposer
			composerRef={createRef()}
			threadLabel="Twingo"
			draft=""
			onDraftChange={vi.fn()}
			urgent={false}
			onUrgentChange={vi.fn()}
			onKeyDown={vi.fn()}
			onSend={vi.fn()}
			isSending={false}
			lockedReason={null}
			attachments={{
				files: [],
				refused: [{ id: 'r1', name: 'Barrage.jpg', reason }],
				addFiles: vi.fn(),
				removeFile: vi.fn(),
				dismissRefusal: vi.fn(),
				isDropTarget: false,
			}}
		/>
	)
}

const consumptionLink = () => screen.queryByRole('link', { name: /seeConsumption/ })

describe('Messages composer, the refusal line and « Voir la consommation »', () => {
	beforeEach(() => {
		workspace.current = adminOf('ADMIN')
	})

	it('announces the refusal to a screen reader, with its reason', () => {
		render(<Composer />)
		const alert = screen.getByRole('alert')
		expect(alert.textContent).toContain('Barrage.jpg')
		expect(alert.textContent).toContain('workspace.messages.files.refused.storage')
	})

	it('an Admin of the owning Organisation gets the link under the field', () => {
		render(<Composer />)
		expect(consumptionLink()?.getAttribute('href')).toBe('/organizations/org-1/consumption')
	})

	it('not an Editor', () => {
		workspace.current = adminOf('EDITOR')
		render(<Composer />)
		expect(consumptionLink()).toBeNull()
	})

	it('not the Admin of an invited Organisation, who has no role in the owning one', () => {
		workspace.current = adminOf(null)
		render(<Composer />)
		expect(consumptionLink()).toBeNull()
	})

	it('not on a public link, outside the workspace', () => {
		workspace.current = null
		render(<Composer />)
		expect(consumptionLink()).toBeNull()
	})

	it('not without a space refusal', () => {
		render(<Composer reason="type" />)
		expect(consumptionLink()).toBeNull()
	})
})

describe('consumptionOrganizationId', () => {
	it('not without an owning Organisation', () => {
		expect(consumptionOrganizationId({ owningOrganizationId: null }, 'ADMIN')).toBeNull()
	})
})
