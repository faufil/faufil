import { createContext, useContext } from 'react'

import type { MessageAttachment } from '@faufil/domain'

// What a Message's files can do in the open conversation: open a photo in the viewer,
// and for an Admin of the Operation, remove a file. Absent (null) on the map bubble and the
// public link, where a thumbnail stays a plain picture.
export interface MessageFilesActions {
	open: (messageId: string, attachmentId: string) => void
	// `null` unless the caller is an Admin of the Operation.
	requestRemove: ((attachment: MessageAttachment) => void) | null
}

export const MessageFilesContext = createContext<MessageFilesActions | null>(null)

export function useMessageFilesActions(): MessageFilesActions | null {
	return useContext(MessageFilesContext)
}

// Once a file is removed, the control that had the focus (its thumbnail, its trash
// button, the viewer's « Retirer ») is gone with it: the focus goes to the open viewer, else
// to the conversation, never to the page body.
export function focusAfterRemoval() {
	const viewer = document.querySelector<HTMLElement>('[data-photo-viewer]')
	const target = viewer ?? document.querySelector<HTMLElement>('[role="log"]')
	target?.focus()
}
