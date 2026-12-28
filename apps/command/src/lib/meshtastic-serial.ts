// The App PC "private reception" serial bridge. A Meshtastic receiver node,
// plugged into the poste over USB and configured on the Operation's channel, **decrypts the
// mesh itself** and streams already-decrypted Position packets over serial; the App PC parses
// them (via `@meshtastic/js` over Web Serial — no browser crypto) and pushes them to the
// server through `tracker.reportByNodeBatch`, which resolves each `nodeId` to its
// bound Moyen. Works identically off-grid (local API) and cloud (remote API) — the poste IS
// the gateway.
//
// This module is the **pure, testable core**: mapping a decoded frame to a report and
// batching frames for the API. The actual Web Serial + `@meshtastic/js` connection is a
// device-QA seam (`MeshtasticSource`) — a real receiver node and a Chromium Web Serial
// session can only be exercised on hardware.
import type { ReportByNodeInput } from '@faufil/domain'

// A decoded Meshtastic Position frame, normalized from whatever `@meshtastic/js` emits — only
// the fields the report needs. Battery/firmware ride along when a Telemetry frame for the same
// node accompanied the position.
export interface MeshtasticPositionFrame {
	// The numeric node id (the packet's `from`), unsigned 32-bit.
	nodeNum: number
	// Latitude/longitude as Meshtastic integer degrees (× 1e7).
	latitudeI: number
	longitudeI: number
	// Position time in unix seconds, if the packet carried one; else the receipt time is used.
	timeSeconds?: number
	batteryLevel?: number | null
	firmwareVersion?: string | null
}

// The canonical Meshtastic node-id string: `!` + the zero-padded 8-hex of the unsigned node
// number. This is the same `nodeId` the registry stores and `reportByNode` resolves against.
export function nodeNumToNodeId(nodeNum: number): string {
	return `!${(nodeNum >>> 0).toString(16).padStart(8, '0')}`
}

// Map a decoded frame to a `reportByNode` input, or null to drop it. A frame with no usable
// fix — non-finite or the 0/0 null island Meshtastic emits before its first GPS lock — is
// dropped rather than reported as a position off the coast of Africa.
export function meshtasticFrameToReport(
	frame: MeshtasticPositionFrame,
	receivedAt: Date,
): ReportByNodeInput | null {
	if (!Number.isFinite(frame.latitudeI) || !Number.isFinite(frame.longitudeI)) return null
	if (frame.latitudeI === 0 && frame.longitudeI === 0) return null
	return {
		nodeId: nodeNumToNodeId(frame.nodeNum),
		lat: frame.latitudeI / 1e7,
		lon: frame.longitudeI / 1e7,
		batteryLevel: frame.batteryLevel ?? null,
		firmwareVersion: frame.firmwareVersion ?? null,
		capturedAt: frame.timeSeconds ? new Date(frame.timeSeconds * 1000) : receivedAt,
	}
}

// A size-bounded buffer that flushes a batch of reports to `onFlush` — automatically once it
// hits `maxBatch`, or on demand (the bridge flushes on a timer, on disconnect, and on stop).
export function createReportBuffer(options: {
	maxBatch: number
	onFlush: (reports: ReportByNodeInput[]) => void
}): { add: (report: ReportByNodeInput) => void; flush: () => void; size: () => number } {
	let pending: ReportByNodeInput[] = []
	function flush() {
		if (pending.length === 0) return
		const batch = pending
		pending = []
		options.onFlush(batch)
	}
	return {
		add(report) {
			pending.push(report)
			if (pending.length >= options.maxBatch) flush()
		},
		flush,
		size: () => pending.length,
	}
}

// The device-QA seam: the source of decoded frames + a disconnect signal. The real
// implementation wraps `@meshtastic/js`'s SerialConnection over Web Serial; a stub can drive
// the bridge in tests without hardware.
export interface MeshtasticSource {
	onPositionFrame(handler: (frame: MeshtasticPositionFrame) => void): () => void
	onDisconnect(handler: () => void): () => void
}

export interface SerialBridgeDeps {
	source: MeshtasticSource
	// Push a batch of reports to the server (→ trpc `tracker.reportByNodeBatch`).
	sendBatch: (reports: ReportByNodeInput[]) => Promise<unknown>
	now?: () => Date
	maxBatch?: number
	flushIntervalMs?: number
	// Injectable timers so the periodic flush is deterministic in tests. Typed as a plain
	// number handle (App PC is a browser) to stay clear of the node-vs-DOM `Timeout` split.
	setInterval?: (handler: () => void, ms: number) => number
	clearInterval?: (handle: number) => void
	onError?: (error: unknown) => void
}

// Wire a source to the API: map each decoded frame to a report, buffer it, and flush the batch
// on size, on a periodic timer (the trickle case), on disconnect, and on stop — so a USB
// unplug never strands pending frames, and each frame is attributed to the right Moyen by its
// `nodeId` server-side (T2). Returns a controller to stop + detach.
export function startMeshtasticSerialBridge(deps: SerialBridgeDeps): { stop: () => void } {
	const now = deps.now ?? (() => new Date())
	const scheduleInterval =
		deps.setInterval ??
		((handler: () => void, ms: number) => setInterval(handler, ms) as unknown as number)
	const cancelInterval = deps.clearInterval ?? ((handle: number) => clearInterval(handle))
	const buffer = createReportBuffer({
		maxBatch: deps.maxBatch ?? 50,
		onFlush: (reports) => {
			void deps.sendBatch(reports).catch((error) => deps.onError?.(error))
		},
	})

	const offFrame = deps.source.onPositionFrame((frame) => {
		const report = meshtasticFrameToReport(frame, now())
		if (report) buffer.add(report)
	})
	const offDisconnect = deps.source.onDisconnect(() => buffer.flush())
	const timer = scheduleInterval(() => buffer.flush(), deps.flushIntervalMs ?? 3000)

	return {
		stop() {
			offFrame()
			offDisconnect()
			cancelInterval(timer)
			buffer.flush()
		},
	}
}
