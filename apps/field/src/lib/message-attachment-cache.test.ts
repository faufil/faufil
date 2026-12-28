import {
	type AttachmentFileRef,
	AttachmentUnavailable,
	type CacheFs,
	createAttachmentCache,
	localFileName,
} from './message-attachment-cache'
import { openPdfAttachment } from './open-pdf-attachment'

const ID = '11111111-1111-4111-8111-111111111111'
const photo: AttachmentFileRef = { id: ID, mimeType: 'image/webp', name: 'IMG_0001.jpg' }
const plan: AttachmentFileRef = { id: ID, mimeType: 'application/pdf', name: 'Plan: secteur 3' }

function fakeFs(download: CacheFs['download']) {
	const files = new Set<string>()
	const fs: CacheFs = {
		exists: jest.fn(async (path: string) => files.has(path)),
		mkdir: jest.fn(async () => {}),
		moveFile: jest.fn(async (from: string, to: string) => {
			files.delete(from)
			files.add(to)
		}),
		unlink: jest.fn(async (path: string) => {
			files.delete(path)
		}),
		download: jest.fn(async (url, toFile, headers) => {
			const status = await download(url, toFile, headers)
			files.add(toFile)
			return status
		}),
	}
	return { fs, files }
}

function cacheWith(fs: CacheFs) {
	return createAttachmentCache({
		fs,
		root: '/cache/message-attachments',
		apiUrl: () => 'https://api.example.org',
		headers: () => ({ Authorization: 'Bearer secret-token', Origin: 'https://app.example.org' }),
	})
}

describe('attachment cache', () => {
	it('downloads with the session in a header, never in the URL', async () => {
		const { fs } = fakeFs(async () => 200)
		const uri = await cacheWith(fs).ensure(photo, 'thumbnail')

		expect(uri).toBe(`file:///cache/message-attachments/${ID}/thumbnail.webp`)
		const [url, , headers] = (fs.download as jest.Mock).mock.calls[0]
		expect(url).toBe(`https://api.example.org/api/message-attachments/${ID}/thumbnail`)
		expect(url).not.toContain('secret-token')
		expect(headers.Authorization).toBe('Bearer secret-token')
	})

	it('opens a file already kept on the phone without the network', async () => {
		const { fs } = fakeFs(async () => 200)
		const cache = cacheWith(fs)
		await cache.ensure(photo, 'main')
		;(fs.download as jest.Mock).mockRejectedValue(new Error('offline'))

		await expect(cache.ensure(photo, 'main')).resolves.toBe(
			`file:///cache/message-attachments/${ID}/main.webp`,
		)
		expect(fs.download).toHaveBeenCalledTimes(1)
	})

	it('says « no network » when nothing came back, and leaves no partial file', async () => {
		const { fs, files } = fakeFs(async () => {
			throw new Error('Network request failed')
		})
		const error = await cacheWith(fs)
			.ensure(photo, 'thumbnail')
			.catch((caught) => caught)
		expect(error).toBeInstanceOf(AttachmentUnavailable)
		expect(error.reason).toBe('offline')
		expect([...files]).toEqual([])
	})

	it('says the file is gone on a 404 (removed, or out of reach)', async () => {
		const { fs, files } = fakeFs(async () => 404)
		const error = await cacheWith(fs)
			.ensure(photo, 'main')
			.catch((caught) => caught)
		expect(error.reason).toBe('gone')
		expect([...files]).toEqual([])
	})

	it('downloads once when two tiles ask for the same file', async () => {
		const { fs } = fakeFs(async () => 200)
		const cache = cacheWith(fs)
		await Promise.all([cache.ensure(photo, 'thumbnail'), cache.ensure(photo, 'thumbnail')])
		expect(fs.download).toHaveBeenCalledTimes(1)
	})

	it('names a PDF copy after the file, without path characters', () => {
		expect(localFileName(plan, 'main')).toBe('Plan_ secteur 3.pdf')
		expect(localFileName({ ...plan, name: null }, 'main')).toBe('document.pdf')
		expect(localFileName({ ...plan, name: 'rapport.PDF' }, 'main')).toBe('rapport.PDF')
	})
})

describe('openPdfAttachment', () => {
	const noReader = Object.assign(new Error('no activity'), { code: 'UNABLE_TO_OPEN_FILE_TYPE' })
	const deps = (overrides: Partial<Parameters<typeof openPdfAttachment>[1]> = {}) => ({
		ensure: jest.fn(async () => 'file:///cache/plan.pdf'),
		view: jest.fn(async () => null),
		isNoReader: (error: unknown) => error === noReader,
		...overrides,
	})

	it('opens the downloaded copy in the phone’s reader, titled with its name', async () => {
		const opened = deps()
		await expect(openPdfAttachment(plan, opened)).resolves.toBe('opened')
		expect(opened.view).toHaveBeenCalledWith('file:///cache/plan.pdf', 'Plan: secteur 3')
	})

	it('says so when the phone has no PDF reader', async () => {
		const outcome = await openPdfAttachment(
			plan,
			deps({
				view: jest.fn(async () => {
					throw noReader
				}),
			}),
		)
		expect(outcome).toBe('no-reader')
	})

	it('says « no network » when the PDF was never downloaded', async () => {
		const outcome = await openPdfAttachment(
			plan,
			deps({
				ensure: jest.fn(async () => {
					throw new AttachmentUnavailable('offline')
				}),
			}),
		)
		expect(outcome).toBe('offline')
	})
})
