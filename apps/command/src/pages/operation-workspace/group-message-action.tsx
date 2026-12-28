import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'

import { generateId } from '@faufil/domain'

import { useTRPC } from '@/lib/trpc'

import { GroupMessageDialog, type GroupMessageRecipient } from './group-message-dialog'
import { assetThreadTarget, canWriteThread, toThreadInputFields } from './messages-panel-helpers'
import type { BulkRun } from './selection-bulk'
import type { OperationWorkspaceValue } from './workspace-context'

// Runs `send` for each of `assetIds`; `false` means not called, reported as not writable.
export type RunMessageBulk = (assetIds: string[], send: BulkRun) => Promise<void>

// « Message à chacun »: the same text in each selected
// Moyen's thread, one `message.send` per Moyen, with the write gate of the Messages panel.
export function useGroupMessage(
	ws: OperationWorkspaceValue,
	ids: string[],
	nameOf: (assetId: string) => string,
	runBulk: RunMessageBulk,
) {
	const trpc = useTRPC()
	// Each failure goes into the grouped report: no toast per call.
	const send = useMutation(
		trpc.message.send.mutationOptions({ meta: { suppressErrorToast: true } }),
	)
	// The recipients the window opened with, frozen: null while it is closed.
	const [open, setOpen] = useState<GroupMessageRecipient[] | null>(null)
	const recipients = ids.map((id) => {
		const owner = ws.assets?.find((a) => a.id === id)?.organizationId ?? null
		const writable = canWriteThread(ws.myMessageIdentity, assetThreadTarget(id), owner)
		return { id, name: nameOf(id), writable }
	})

	// The threads the caller cannot write to are never called.
	function sendToEach(to: GroupMessageRecipient[], text: string, urgent: boolean) {
		const writable = new Set(to.filter((r) => r.writable).map((r) => r.id))
		const input = { operationId: ws.operationId, text, urgent }
		return runBulk(
			to.map((r) => r.id),
			(id) =>
				writable.has(id) &&
				send.mutateAsync({
					id: generateId(),
					...input,
					...toThreadInputFields(assetThreadTarget(id)),
				}),
		)
	}

	return {
		writableCount: recipients.filter((r) => r.writable).length,
		onOpen: () => setOpen(recipients),
		dialog: open && (
			<GroupMessageDialog
				recipients={open}
				onSend={({ text, urgent }) => sendToEach(open, text, urgent)}
				onClose={() => setOpen(null)}
			/>
		),
	}
}
