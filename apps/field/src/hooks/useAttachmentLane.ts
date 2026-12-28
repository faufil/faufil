import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect } from 'react'

import { drainAttachmentLane } from '../lib/message-attachment-lane'
import { invalidateForEntry } from '../lib/outbox-invalidation'
import { sendOutboxEntry } from '../lib/outbox-send'
import type { OutboxEntry } from '../lib/poi-outbox'
import { readPoiOutbox } from '../lib/poi-outbox-store'
import { deleteQueuedFiles, uploadQueuedFile } from '../lib/queued-attachment-files'
import { recordRefusedFiles } from '../lib/sent-without-files'
import { useServerProfile } from '../lib/server-profile'
import { useTRPC, useTRPCClient } from '../lib/trpc'
import { useOutboxRetryScheduler } from './useOutboxRetryScheduler'

export interface AttachmentLaneControls {
	drainLane: () => void // runs beside the ordered loop, never behind it
	resetLaneBackoff: () => void // a fresh signal (network back, banner tap) earns a fresh try
}

// The lane's wiring, with its own backoff, not the ordered loop's.
export function useAttachmentLane(
	commit: (next: OutboxEntry[]) => Promise<void>,
): AttachmentLaneControls {
	const trpcClient = useTRPCClient()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const { profile } = useServerProfile()
	const { scheduleRetry, clearRetryTimer, resetAttempts, registerDrain } = useOutboxRetryScheduler()

	const resetLaneBackoff = useCallback(() => {
		resetAttempts()
		clearRetryTimer()
	}, [resetAttempts, clearRetryTimer])

	const drainLane = useCallback(() => {
		void drainAttachmentLane({
			read: readPoiOutbox,
			commit,
			upload: (entry, file, onProgress) => uploadQueuedFile(profile, entry, file, onProgress),
			send: (entry) => sendOutboxEntry(trpcClient, entry),
			deleteFiles: (entry) => deleteQueuedFiles(entry.attachments),
			onSent: (entry) =>
				void recordRefusedFiles(entry).finally(() => invalidateForEntry(queryClient, trpc, entry)),
			retryLater: scheduleRetry,
			drained: resetLaneBackoff,
		})
	}, [commit, profile, trpcClient, queryClient, trpc, scheduleRetry, resetLaneBackoff])

	useEffect(() => {
		registerDrain(async () => drainLane())
	}, [drainLane, registerDrain])

	return { drainLane, resetLaneBackoff }
}
