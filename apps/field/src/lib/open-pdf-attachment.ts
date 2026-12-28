import { type AttachmentFileRef, AttachmentUnavailable } from './message-attachment-cache'

// Tap on a PDF: download it (or reuse the copy), then hand it to the phone's
// reader. Each failure has its own words in the bubble.
export type OpenPdfOutcome = 'opened' | 'offline' | 'gone' | 'no-reader' | 'failed'

export interface OpenPdfDeps {
	ensure: (attachment: AttachmentFileRef) => Promise<string>
	view: (uri: string, title: string) => Promise<unknown>
	isNoReader: (error: unknown) => boolean
}

export async function openPdfAttachment(
	attachment: AttachmentFileRef,
	deps: OpenPdfDeps,
): Promise<OpenPdfOutcome> {
	let uri: string
	try {
		uri = await deps.ensure(attachment)
	} catch (error) {
		return error instanceof AttachmentUnavailable ? error.reason : 'failed'
	}
	try {
		await deps.view(uri, attachment.name ?? '')
		return 'opened'
	} catch (error) {
		return deps.isNoReader(error) ? 'no-reader' : 'failed'
	}
}
