import type { MessageAttachment } from '@faufil/domain'
import { useEffect, useRef } from 'react'

import { deleteAttachmentFiles } from '../lib/message-attachment-files'

// An Admin removed a file: the copy kept on this phone goes too,
// as soon as the polled list says so. Once per file and app session.
export function useEvictRemovedAttachments(
	messages: ReadonlyArray<{ attachments: MessageAttachment[] }> | undefined,
	evict: (id: string) => Promise<void> = deleteAttachmentFiles,
): void {
	const evictedRef = useRef(new Set<string>())
	useEffect(() => {
		for (const message of messages ?? []) {
			for (const attachment of message.attachments ?? []) {
				if (!attachment.removed || evictedRef.current.has(attachment.id)) continue
				evictedRef.current.add(attachment.id)
				void evict(attachment.id)
			}
		}
	}, [messages, evict])
}
