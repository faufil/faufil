import { useCallback, useEffect, useRef, useState } from 'react'

import { startMeshtasticSerialBridge } from '../lib/meshtastic-serial'
import { isWebSerialAvailable, openMeshtasticSource } from '../lib/meshtastic-source'
import { trpcClient } from '../lib/trpc'

// App PC control for the private serial bridge: connect a plugged-in
// Meshtastic receiver node, stream its decoded Position packets, and push them to the server
// via `tracker.reportByNodeBatch` (which attributes each to its bound Moyen by nodeId). The
// mapping + batching is the tested `meshtastic-serial` core; this hook wires it to the live
// tRPC client and the (device-QA) Web Serial source, and exposes a connect/disconnect toggle.
//
// `available` is false outside a Chromium secure context, so the UI can hide the control.
// Real reception is the device-QA step (see meshtastic-source.ts).
export function useMeshtasticSerialBridge(): {
	available: boolean
	connected: boolean
	connect: () => Promise<void>
	disconnect: () => void
} {
	const [connected, setConnected] = useState(false)
	const bridgeRef = useRef<{ stop: () => void } | null>(null)

	const disconnect = useCallback(() => {
		bridgeRef.current?.stop()
		bridgeRef.current = null
		setConnected(false)
	}, [])

	const connect = useCallback(async () => {
		if (bridgeRef.current) return
		const source = await openMeshtasticSource()
		if (!source) return
		bridgeRef.current = startMeshtasticSerialBridge({
			source,
			sendBatch: (reports) => trpcClient.tracker.reportByNodeBatch.mutate({ reports }),
			onError: (error) => console.warn('[meshtastic] serial bridge error', error),
		})
		setConnected(true)
	}, [])

	// Tear the bridge down if the component unmounts while connected.
	useEffect(() => () => bridgeRef.current?.stop(), [])

	return { available: isWebSerialAvailable(), connected, connect, disconnect }
}
