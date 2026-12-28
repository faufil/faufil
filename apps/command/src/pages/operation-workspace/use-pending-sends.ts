import { useRef, useState } from 'react'

import { generateId } from '@faufil/domain'

import { uploadMessageAttachment } from '@/lib/message-attachment-api'

import type { PendingSend } from './messages-optimistic-sends'
import type { ThreadTarget } from './messages-panel-helpers'
import { type SendInput, type Upload, isAbort, newPendingSend } from './pending-send-files'
import { toSendInput } from './pending-send-files'
import { StorageRefused, uploadKeepingRefusals } from './storage-refused-send'

export type OutgoingMessage = Parameters<typeof newPendingSend>[1]

// A plain optimistic array, not a persisted queue (the PC is always connected):
// "Envoi…" at once, gone on success or reload, "failed" with Réessayer. Files first.
export function usePendingSends(deps: {
	operationId: string
	sendAsync: (input: SendInput) => Promise<unknown>
	onSent: () => void
	onCancelled?: (pending: PendingSend) => void
	onStorageRefused?: (pending: PendingSend, refusedFileIds: string[]) => void
	upload?: Upload
}) {
	const { operationId, sendAsync, onSent, upload = uploadMessageAttachment } = deps
	const [pendingSends, setPendingSends] = useState<Array<PendingSend>>([])
	const controllers = useRef(new Map<string, AbortController>())
	const without = (id: string) => (list: PendingSend[]) => list.filter((p) => p.localId !== id)
	const patch = (id: string, change: Partial<PendingSend>) =>
		setPendingSends((list) => list.map((p) => (p.localId === id ? { ...p, ...change } : p)))

	async function run(entry: PendingSend) {
		const controller = new AbortController()
		controllers.current.set(entry.localId, controller)
		try {
			const { signal } = controller
			const onChange = (change: Partial<PendingSend>) => patch(entry.localId, change)
			await uploadKeepingRefusals(entry, { operationId, upload, signal, onChange })
			if (signal.aborted) return
			// From here on the Message is on its way: too late to cancel.
			controllers.current.delete(entry.localId)
			patch(entry.localId, { status: 'sending' })
			await sendAsync(toSendInput(entry, operationId))
			onSent()
			setPendingSends(without(entry.localId))
		} catch (error) {
			controllers.current.delete(entry.localId)
			if (error instanceof StorageRefused) {
				setPendingSends(without(entry.localId))
				deps.onStorageRefused?.(entry, error.fileIds)
			} else if (!isAbort(error)) patch(entry.localId, { status: 'failed' })
		}
	}

	function start(entry: PendingSend) {
		setPendingSends((list) => [...without(entry.localId)(list), entry])
		void run(entry)
	}

	// A retry keeps its id, text, Urgent flag, quote and the files already uploaded.
	function retryPendingSend(localId: string) {
		const entry = pendingSends.find((p) => p.localId === localId)
		if (!entry) return
		const remaining = entry.files.some((file) => !entry.uploadedIds.includes(file.id))
		start({ ...entry, status: remaining ? 'uploading' : 'sending' })
	}

	// Stops the files still going up; `onCancelled` puts text and files back in the composer.
	function cancelPendingSend(localId: string) {
		const entry = pendingSends.find((p) => p.localId === localId)
		const controller = controllers.current.get(localId)
		if (!entry || !controller) return
		controller.abort()
		controllers.current.delete(localId)
		setPendingSends(without(localId))
		deps.onCancelled?.(entry)
	}

	return {
		pendingSends,
		sendMessage: (target: ThreadTarget, message: OutgoingMessage) =>
			start(newPendingSend(target, message, generateId())),
		retryPendingSend,
		cancelPendingSend,
	}
}
