import type { OfflinePack, OfflinePackStatus } from '@maplibre/maplibre-react-native'
import { useCallback, useEffect, useRef, useState } from 'react'

import type { OfflinePackSnapshot } from '../lib/offline-map-card'
import { isOfflinePackMetadata, toErrorMessage } from '../lib/offline-map-pack'
import {
	type DownloadOperationPackRequest,
	addPackListeners,
	deleteOperationPack,
	downloadOperationPack,
	getOperationPack,
	removePackListeners,
} from '../lib/offline-map-pack-manager'
import { useAppStateActive } from './useAppStateActive'

// The Opération's offline map as the native module sees it. Held by the map
// screen, not by the sheet: the map needs the pack's basemap while offline, and
// a download keeps reporting progress after the sheet is closed.
export function useOfflineMapPack(operationId: string) {
	const [pack, setPack] = useState<OfflinePack | null>(null)
	const [loaded, setLoaded] = useState(false)
	const [status, setStatus] = useState<OfflinePackStatus | null>(null)
	const [error, setError] = useState<string | null>(null)
	const [busy, setBusy] = useState(false)

	const handleProgress = useCallback((_pack: OfflinePack, next: OfflinePackStatus) => {
		setStatus(next)
		if (next.state === 'complete') setError(null)
	}, [])
	const handleError = useCallback((_pack: OfflinePack, err: { message: string }) => {
		setError(err.message)
	}, [])

	// A pack from a previous session carries no listener of its own (`getPacks()`).
	useEffect(() => {
		let cancelled = false
		let listenedPackId: string | null = null
		setLoaded(false)
		setStatus(null)
		setError(null)
		getOperationPack(operationId)
			.then(async (found) => {
				if (cancelled) return
				setPack(found ?? null)
				setLoaded(true)
				if (!found) return
				const initial = await found.status()
				if (cancelled) return
				setStatus(initial)
				await addPackListeners(found.id, handleProgress, handleError)
				listenedPackId = found.id
			})
			.catch((err: unknown) => {
				if (cancelled) return
				setLoaded(true)
				setError(toErrorMessage(err))
			})
		return () => {
			cancelled = true
			if (listenedPackId) removePackListeners(listenedPackId)
		}
	}, [operationId, handleProgress, handleError])

	// Paused in the background, resumed on return, only while downloading.
	const active = useAppStateActive()
	const wasActiveRef = useRef(active)
	useEffect(() => {
		if (pack && status?.state === 'active') {
			if (wasActiveRef.current && !active) void pack.pause()
			else if (!wasActiveRef.current && active) void pack.resume()
		}
		wasActiveRef.current = active
	}, [active, pack, status?.state])

	async function run(action: () => Promise<void>) {
		setError(null)
		setBusy(true)
		try {
			await action()
		} catch (err) {
			setError(toErrorMessage(err))
		} finally {
			setBusy(false)
		}
	}

	function download(request: DownloadOperationPackRequest) {
		return run(async () => {
			const created = await downloadOperationPack(request, handleProgress, handleError)
			setPack(created)
			setLoaded(true)
			setStatus(await created.status())
		})
	}

	function remove() {
		const current = pack
		if (!current) return Promise.resolve()
		return run(async () => {
			await deleteOperationPack(current)
			removePackListeners(current.id)
			setPack(null)
			setStatus(null)
		})
	}

	// An interrupted pack resumes where it stopped.
	function resume() {
		setError(null)
		if (pack) void pack.resume()
	}

	const snapshot: OfflinePackSnapshot | null =
		pack && isOfflinePackMetadata(pack.metadata) ? { metadata: pack.metadata, status } : null

	return { loaded, pack: snapshot, error, busy, download, remove, resume }
}
