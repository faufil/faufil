import type { MessageAttachment } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'

import {
	attachmentSummary,
	formatFileSize,
	imageGrid,
	messagePreviewText,
	removedLabelKey,
	resolveQuoteWithFiles,
	splitAttachments,
} from './message-attachment-display'

const i18n = createI18nInstance('fr')
const t = i18n.t.bind(i18n) as (key: string, options?: Record<string, unknown>) => string

function file(overrides: Partial<MessageAttachment> = {}): MessageAttachment {
	return {
		id: `00000000-0000-4000-8000-${Math.random().toString().slice(2, 14).padEnd(12, '0')}`,
		mimeType: 'image/webp',
		size: 120_000,
		name: 'photo.jpg',
		width: 2048,
		height: 1536,
		removed: false,
		...overrides,
	}
}

const pdf = (overrides: Partial<MessageAttachment> = {}) =>
	file({ mimeType: 'application/pdf', name: 'plan.pdf', width: null, height: null, ...overrides })

describe('splitAttachments', () => {
	it('separates photos, PDF and removed files', () => {
		const removed = file({ removed: true, name: null })
		const parts = splitAttachments([file(), pdf(), removed])
		expect(parts.images).toHaveLength(1)
		expect(parts.documents).toHaveLength(1)
		expect(parts.removed).toEqual([removed])
	})
})

describe('imageGrid', () => {
	it('shows a lone photo on its own', () => {
		expect(imageGrid([file()])).toMatchObject({ hiddenCount: 0 })
		expect(imageGrid([file()]).tiles).toHaveLength(1)
	})

	it('shows four tiles and « +2 » for six photos', () => {
		const grid = imageGrid([file(), file(), file(), file(), file(), file()])
		expect(grid.tiles).toHaveLength(4)
		expect(grid.hiddenCount).toBe(2)
	})
})

describe('removed files', () => {
	it('says « Image retirée » or « Document retiré »', () => {
		expect(t(removedLabelKey(file({ removed: true })))).toBe('Image retirée')
		expect(t(removedLabelKey(pdf({ removed: true })))).toBe('Document retiré')
	})
})

describe('attachmentSummary and messagePreviewText', () => {
	it('stands for a Message without text: « Photo », « 3 photos », « Document »', () => {
		expect(attachmentSummary([file()], t)).toBe('Photo')
		expect(attachmentSummary([file(), file(), file()], t)).toBe('3 photos')
		expect(attachmentSummary([pdf()], t)).toBe('Document')
	})

	it('keeps the text when there is one', () => {
		expect(messagePreviewText({ text: 'RAS', attachments: [file()] }, t)).toBe('RAS')
		expect(messagePreviewText({ text: '', attachments: [file(), file()] }, t)).toBe('2 photos')
		expect(messagePreviewText({ text: 'RAS' }, t)).toBe('RAS')
	})
})

describe('resolveQuoteWithFiles', () => {
	const base = {
		text: '',
		authorId: 'pc-user',
		authorName: 'Marie',
		isDescending: true,
		replyToMessageId: null as string | null,
		attachments: [] as MessageAttachment[],
	}
	const context = (channelMessages: (typeof base & { id: string })[]) => ({
		channelMessages,
		selfId: 'me',
		labels: {
			self: 'Vous',
			pc: 'la Coordo',
			deletedAuthor: 'Compte supprimé',
			nameRemoved: 'Nom retiré',
		},
		describeFiles: (files: MessageAttachment[]) => attachmentSummary(files, t),
	})

	it('quotes a photo-only Message as « Photo »', () => {
		const quoted = { ...base, id: 'q', attachments: [file()] }
		const reply = { ...base, id: 'r', authorId: 'me', isDescending: false, replyToMessageId: 'q' }
		expect(resolveQuoteWithFiles(reply, context([quoted, reply]))).toEqual({
			author: 'Marie',
			text: 'Photo',
		})
	})

	it('keeps the quoted text when there is one', () => {
		const quoted = { ...base, id: 'q', text: 'Rendez-vous au PC', attachments: [file()] }
		const reply = { ...base, id: 'r', replyToMessageId: 'q' }
		expect(resolveQuoteWithFiles(reply, context([quoted, reply]))?.text).toBe('Rendez-vous au PC')
	})
})

describe('formatFileSize', () => {
	it('writes the size in the reader’s language', () => {
		expect(formatFileSize(340 * 1024, 'fr')).toBe('340 Ko')
		expect(formatFileSize(1.5 * 1024 * 1024, 'fr')).toBe('1,5 Mo')
		expect(formatFileSize(1.5 * 1024 * 1024, 'en')).toBe('1.5 MB')
		expect(formatFileSize(512, 'en')).toBe('512 B')
	})
})
