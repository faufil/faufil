import { createI18nInstance } from '@faufil/i18n'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { MessageAttachment } from '@faufil/domain'

import type { MessageRow } from './messages-row-types'

// The photo viewer and an Admin's removal, through the provider the conversation uses.
const mutate = vi.fn()

// The mutation succeeds at once: its onSuccess runs as the server's answer would.
vi.mock('@tanstack/react-query', () => ({
	useMutation: (options: { onSuccess?: () => void }) => ({
		mutate: (input: unknown) => {
			mutate(input)
			options.onSuccess?.()
		},
		isPending: false,
		error: null,
		reset: vi.fn(),
	}),
}))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		message: { removeAttachment: { mutationOptions: (options: unknown) => options } },
	}),
}))
vi.mock('@/lib/message-attachment-api', () => ({
	messageAttachmentUrl: (id: string, variant: string) => `/files/${id}/${variant}`,
}))

const { I18nextProvider } = await import('react-i18next')
const { MessageFilesProvider } = await import('./message-files-provider')
const { MessageAttachments } = await import('./message-bubble-attachments')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})
beforeEach(() => mutate.mockReset())

const ASSET = { id: 'asset-log', name: 'Log' }

function image(id: string, overrides: Partial<MessageAttachment> = {}): MessageAttachment {
	return {
		id,
		mimeType: 'image/webp',
		size: 1000,
		name: `${id}.jpg`,
		width: 1600,
		height: 1200,
		removed: false,
		...overrides,
	}
}
const PDF: MessageAttachment = {
	id: 'plan',
	mimeType: 'application/pdf',
	size: 2048,
	name: 'Plan.pdf',
	width: null,
	height: null,
	removed: false,
}

function message(attachments: MessageAttachment[]): MessageRow {
	return {
		id: 'm1',
		text: 'Rue Rabelais fermée, on ne passe pas.',
		authorId: 'u1',
		authorName: 'Robert',
		authorAssetId: ASSET.id,
		urgent: false,
		replyToMessageId: null,
		lat: 45.76,
		lon: 4.83,
		capturedAt: null,
		createdAt: '2026-12-22T09:22:00.000Z',
		attachments,
	} as unknown as MessageRow
}

function ui(row: MessageRow, canRemove: boolean, handlers: Record<string, () => void> = {}) {
	return (
		<I18nextProvider i18n={i18n}>
			<MessageFilesProvider
				messages={[row]}
				assets={[ASSET] as never}
				canRemove={canRemove}
				onRemoved={vi.fn()}
				onReply={handlers.onReply}
				onShowOnMap={handlers.onShowOnMap}
			>
				<div
					role="log"
					// biome-ignore lint/a11y/noNoninteractiveTabindex: mirrors the transcript log, which focusAfterRemoval() focuses
					tabIndex={0}
				>
					<MessageAttachments messageId={row.id} attachments={row.attachments} />
				</div>
			</MessageFilesProvider>
		</I18nextProvider>
	)
}

const TWO_PHOTOS = [image('a'), image('b'), PDF]

describe('MessagePhotoViewer', () => {
	it('says when a late message was written', async () => {
		const user = userEvent.setup()
		const late = { ...message(TWO_PHOTOS), writtenAt: '2026-12-22T06:22:00.000Z' } as MessageRow
		render(ui(late, false))
		screen.getByRole('button', { name: 'Ouvrir a.jpg' }).focus()
		await user.keyboard('{Enter}')
		const viewer = await screen.findByRole('dialog', { name: 'Log' })
		expect(viewer.textContent).toContain(' · Écrit à ')
		await user.keyboard('{Escape}')
		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
	})

	it('opens on Entrée, steps with the arrows, closes on Échap and hands the focus back', async () => {
		const user = userEvent.setup()
		render(ui(message(TWO_PHOTOS), false))
		const thumbnail = screen.getByRole('button', { name: 'Ouvrir a.jpg' })
		thumbnail.focus()
		await user.keyboard('{Enter}')

		const viewer = await screen.findByRole('dialog', { name: 'Log' })
		expect(viewer.textContent).toContain('Log')
		expect(viewer.textContent).toContain('Robert · ')
		expect(viewer.textContent).toContain('1 sur 2')
		expect(viewer.textContent).toContain('Rue Rabelais fermée, on ne passe pas.')
		expect(viewer.contains(document.activeElement)).toBe(true)

		await user.keyboard('{ArrowRight}')
		expect(viewer.textContent).toContain('2 sur 2')
		expect(screen.getByRole('img', { name: 'b.jpg' }).getAttribute('src')).toBe('/files/b/main')
		await user.keyboard('{ArrowLeft}')
		expect(viewer.textContent).toContain('1 sur 2')

		// The focus stays inside while open.
		for (let i = 0; i < 8; i++) await user.tab()
		expect(viewer.contains(document.activeElement)).toBe(true)

		await user.keyboard('{Escape}')
		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
		await waitFor(() => expect(document.activeElement).toBe(thumbnail))
	})

	it('offers « Voir sur la carte », « Répondre » and « Télécharger », and no « Retirer » to a non-Admin', async () => {
		const user = userEvent.setup()
		const onReply = vi.fn()
		render(ui(message(TWO_PHOTOS), false, { onReply, onShowOnMap: vi.fn() }))
		expect(screen.queryByRole('button', { name: 'Retirer Plan.pdf' })).toBeNull()
		await user.click(screen.getByRole('button', { name: 'Ouvrir a.jpg' }))
		const viewer = await screen.findByRole('dialog')
		expect(screen.getByRole('button', { name: 'Voir sur la carte' })).toBeTruthy()
		expect(screen.getByRole('link', { name: 'Télécharger' }).getAttribute('href')).toBe(
			'/files/a/main',
		)
		expect(screen.queryByRole('button', { name: 'Retirer' })).toBeNull()
		// « Répondre » runs once the viewer is gone, so the composer keeps the focus it takes.
		await user.click(screen.getByRole('button', { name: 'Répondre' }))
		await waitFor(() => expect(onReply).toHaveBeenCalledOnce())
		expect(viewer.isConnected).toBe(false)
	})

	it('lets an Admin remove a photo after a confirmation whose first focus is « Annuler »', async () => {
		const user = userEvent.setup()
		render(ui(message(TWO_PHOTOS), true))
		await user.click(screen.getByRole('button', { name: 'Ouvrir a.jpg' }))
		await user.click(await screen.findByRole('button', { name: 'Retirer' }))

		const confirm = await screen.findByRole('alertdialog', { name: 'Retirer cette image ?' })
		expect(confirm.textContent).toContain('Définitif, pour tout le monde.')
		expect(document.activeElement?.textContent).toBe('Annuler')
		await user.click(screen.getByRole('button', { name: 'Retirer' }))
		expect(mutate).toHaveBeenCalledWith({ attachmentId: 'a' })
	})

	it('lets an Admin remove a PDF from the conversation, behind the same confirmation', async () => {
		const user = userEvent.setup()
		render(ui(message(TWO_PHOTOS), true))
		await user.click(screen.getByRole('button', { name: 'Retirer Plan.pdf' }))
		await screen.findByRole('alertdialog', { name: 'Retirer ce document ?' })
		await user.click(screen.getByRole('button', { name: 'Annuler' }))
		expect(mutate).not.toHaveBeenCalled()
		await waitFor(() =>
			expect(document.activeElement?.getAttribute('aria-label')).toBe('Retirer Plan.pdf'),
		)

		// Removed: its trash button goes with it, so the focus lands on the conversation.
		await user.click(screen.getByRole('button', { name: 'Retirer Plan.pdf' }))
		await user.click(await screen.findByRole('button', { name: 'Retirer' }))
		expect(mutate).toHaveBeenCalledWith({ attachmentId: 'plan' })
		await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
		await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('log')))
	})

	it('says « Image retirée » when the open photo is removed meanwhile', async () => {
		const user = userEvent.setup()
		const { rerender } = render(ui(message(TWO_PHOTOS), false))
		await user.click(screen.getByRole('button', { name: 'Ouvrir b.jpg' }))
		const viewer = await screen.findByRole('dialog')
		rerender(ui(message([image('a'), image('b', { removed: true, name: null }), PDF]), false))
		expect(viewer.textContent).toContain('Image retirée')
		expect(viewer.textContent).toContain('2 sur 2')
		expect(screen.queryByRole('link', { name: 'Télécharger' })).toBeNull()
	})
})
