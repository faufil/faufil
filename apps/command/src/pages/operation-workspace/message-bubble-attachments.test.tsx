import { render, screen } from '@testing-library/react'
import type { TFunction } from 'i18next'
import { describe, expect, it, vi } from 'vitest'

import type { MessageAttachment } from '@faufil/domain'

import { attachmentSummary, formatFileSize } from './message-attachments'
import { MapBubbleThumbnail, MessageAttachments } from './message-bubble-attachments'

vi.mock('@/lib/message-attachment-api', () => ({
	messageAttachmentUrl: (id: string, variant: string) =>
		`/api/message-attachments/${id}/${variant}`,
}))

function image(id: string, overrides: Partial<MessageAttachment> = {}): MessageAttachment {
	const base = { id, mimeType: 'image/webp', size: 1000, name: `${id}.jpg`, removed: false }
	return { ...base, width: 1600, height: 1200, ...overrides }
}
const PDF: MessageAttachment = {
	id: 'pdf',
	mimeType: 'application/pdf',
	size: 1.2 * 1024 * 1024,
	name: 'Plan de circulation.pdf',
	width: null,
	height: null,
	removed: false,
}

const t = ((key: string, options?: { count?: number }) =>
	options?.count === undefined ? key : `${key}:${options.count}`) as unknown as TFunction

describe('MessageAttachments', () => {
	it('loads thumbnails only, in a box sized before they arrive', () => {
		render(<MessageAttachments attachments={[image('a')]} />)
		const img = screen.getByRole('img')
		expect(img.getAttribute('src')).toBe('/api/message-attachments/a/thumbnail')
		expect(img.style.aspectRatio).toBe('1600 / 1200')
	})

	it('shows four tiles at most, the last with « +2 »', () => {
		const six = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => image(id))
		render(<MessageAttachments attachments={six} />)
		expect(screen.getAllByRole('img')).toHaveLength(4)
		expect(screen.getByText('+2')).toBeTruthy()
	})

	it('gives a PDF its name, size and a download link to the file itself', () => {
		render(<MessageAttachments attachments={[PDF]} />)
		expect(screen.getByText('Plan de circulation.pdf')).toBeTruthy()
		expect(screen.getByText('PDF · 1.2 MB')).toBeTruthy()
		const link = screen.getByRole('link', { name: 'workspace.messages.files.download' })
		expect(link.getAttribute('href')).toBe('/api/message-attachments/pdf/main')
	})

	it('says « Image retirée » and « Document retiré » once removed, with nothing to open', () => {
		const removed = [
			image('a', { removed: true, name: null }),
			{ ...PDF, removed: true, name: null },
		]
		render(<MessageAttachments attachments={removed} />)
		expect(screen.getByText('workspace.messages.files.imageRemoved')).toBeTruthy()
		expect(screen.getByText('workspace.messages.files.documentRemoved')).toBeTruthy()
		expect(screen.queryByRole('img')).toBeNull()
		expect(screen.queryByRole('link')).toBeNull()
	})

	it('on the public link: « Image » or « Document », nothing to open', () => {
		render(
			<MessageAttachments attachments={[image('a', { name: null }), { ...PDF, name: null }]} />,
		)
		expect(screen.getByText('workspace.messages.files.image')).toBeTruthy()
		expect(screen.getByText('workspace.messages.files.document')).toBeTruthy()
		expect(screen.queryByRole('img')).toBeNull()
		expect(screen.queryByRole('link')).toBeNull()
	})

	it('the map bubble shows the first photo, none on the public link', () => {
		const { rerender } = render(<MapBubbleThumbnail attachments={[PDF, image('a'), image('b')]} />)
		expect(screen.getByRole('img').getAttribute('src')).toBe('/api/message-attachments/a/thumbnail')
		rerender(<MapBubbleThumbnail attachments={[image('a', { name: null })]} />)
		expect(screen.queryByRole('img')).toBeNull()
	})
})

describe('attachmentSummary', () => {
	it('« Photo », « 3 photos », or the PDF name', () => {
		expect(attachmentSummary([image('a')], t)).toBe('workspace.messages.files.photos:1')
		const three = [image('a'), image('b'), image('c')]
		expect(attachmentSummary(three, t)).toBe('workspace.messages.files.photos:3')
		expect(attachmentSummary([PDF], t)).toBe('Plan de circulation.pdf')
		expect(attachmentSummary([{ ...PDF, name: null }], t)).toBe('workspace.messages.files.document')
		expect(attachmentSummary([], t)).toBe('')
	})

	it('sizes read « 1,2 Mo » in French', () => {
		expect(formatFileSize(1.2 * 1024 * 1024, 'fr')).toBe('1,2 Mo')
		expect(formatFileSize(340 * 1024, 'fr')).toBe('340 Ko')
	})
})
