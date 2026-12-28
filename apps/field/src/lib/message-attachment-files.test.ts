import { unlink } from '@dr.pogodin/react-native-fs'

import { deleteAllAttachmentFiles } from './message-attachment-files'

describe('deleteAllAttachmentFiles', () => {
	it('deletes the downloaded files and the copies still waiting to be sent', async () => {
		await deleteAllAttachmentFiles()
		expect(
			jest
				.mocked(unlink)
				.mock.calls.map(([path]) => path)
				.sort(),
		).toEqual(['/cache/message-attachments', '/documents/message-outbox'])
	})
})
