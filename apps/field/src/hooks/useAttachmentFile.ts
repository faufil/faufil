import { useCallback, useEffect, useState } from 'react'

import {
	type AttachmentCache,
	type AttachmentFileRef,
	AttachmentUnavailable,
	type AttachmentVariant,
} from '../lib/message-attachment-cache'

export type AttachmentFileState =
	| { status: 'loading' }
	| { status: 'ready'; uri: string }
	| { status: 'offline' | 'gone' }

// One file of a bubble or of the viewer: the local copy, or why there is none.
// `retry` starts the download again (« Réessayer »).
export function useAttachmentFile(
	cache: AttachmentCache,
	attachment: AttachmentFileRef,
	variant: AttachmentVariant,
): { state: AttachmentFileState; retry: () => void } {
	const [state, setState] = useState<AttachmentFileState>({ status: 'loading' })
	const [attempt, setAttempt] = useState(0)
	const { id, mimeType, name } = attachment

	// biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` is the retry trigger.
	useEffect(() => {
		let active = true
		setState({ status: 'loading' })
		cache.ensure({ id, mimeType, name }, variant).then(
			(uri) => {
				if (active) setState({ status: 'ready', uri })
			},
			(error) => {
				if (!active) return
				const reason = error instanceof AttachmentUnavailable ? error.reason : 'gone'
				setState({ status: reason })
			},
		)
		return () => {
			active = false
		}
	}, [cache, id, mimeType, name, variant, attempt])

	const retry = useCallback(() => setAttempt((value) => value + 1), [])
	return { state, retry }
}
