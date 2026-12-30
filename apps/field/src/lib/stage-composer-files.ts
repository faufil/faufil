import { type DraftFile, extensionOf, toQueuedAttachment } from './composer-files'
import { deleteQueuedFiles, stageQueuedFile } from './queued-attachment-files'

// Moves the picked files where they wait for the network; a failure leaves none behind.
export async function stageFiles(files: DraftFile[]) {
	const staged = await Promise.allSettled(
		files.map(async (file) =>
			toQueuedAttachment(
				file,
				await stageQueuedFile(file.uri, file.id, extensionOf(file.mimeType)),
			),
		),
	)
	const done = staged.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []))
	if (done.length === files.length) return done
	await deleteQueuedFiles(done)
	return null
}
