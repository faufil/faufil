// The decode/filter/map core of the public-reception daemon, extracted from
// the script's I/O (MQTT + tRPC) so it's unit-testable without a broker or a network. The
// script (meshtastic-mqtt.ts) wires these pure helpers to the public MQTT broker + the tRPC
// client; everything here is deterministic given its inputs.
import type { ReportByNodeInput } from '@faufil/domain'

// A decoded public Meshtastic Position frame — the fields `tracker.reportByNode` needs,
// normalized from the ServiceEnvelope the broker carries (decode is the daemon's I/O seam).
export interface PublicMeshtasticFrame {
	// The numeric node id (the packet `from`), unsigned 32-bit.
	nodeNum: number
	// Latitude/longitude as Meshtastic integer degrees (× 1e7).
	latitudeI: number
	longitudeI: number
	// Position time (unix seconds) if the packet carried one; else the receipt time is used.
	timeSeconds?: number
	batteryLevel?: number | null
}

// The canonical Meshtastic node-id string: `!` + the zero-padded 8-hex of the unsigned node
// number — the same `nodeId` the registry stores and `reportByNode` resolves against.
export function nodeNumToNodeId(nodeNum: number): string {
	return `!${(nodeNum >>> 0).toString(16).padStart(8, '0')}`
}

// Map a decoded public frame to a `reportByNode` input, or null to drop it. A frame with no
// usable fix — non-finite or the 0/0 null island Meshtastic emits before its first GPS lock —
// is dropped rather than injected as a position off the coast of Africa.
export function publicFrameToReport(
	frame: PublicMeshtasticFrame,
	receivedAt: Date,
): ReportByNodeInput | null {
	if (!Number.isFinite(frame.latitudeI) || !Number.isFinite(frame.longitudeI)) return null
	if (frame.latitudeI === 0 && frame.longitudeI === 0) return null
	return {
		nodeId: nodeNumToNodeId(frame.nodeNum),
		lat: frame.latitudeI / 1e7,
		lon: frame.longitudeI / 1e7,
		batteryLevel: frame.batteryLevel ?? null,
		capturedAt: frame.timeSeconds ? new Date(frame.timeSeconds * 1000) : receivedAt,
	}
}

// Whether a node id is one of the registered+bound public devices discovered from the API.
// The global public broker carries the whole mesh; the daemon only forwards frames from nodes
// it knows are bound (an unregistered one is dropped here, before the API call — a belt to the
// server-side `reportByNode` NOT_FOUND rejection's braces).
export function isKnownPublicNode(nodeId: string, knownNodeIds: ReadonlySet<string>): boolean {
	return knownNodeIds.has(nodeId)
}

// Build the discovery set from the API's list of public binding node ids.
export function toKnownNodeSet(nodes: ReadonlyArray<{ nodeId: string }>): Set<string> {
	return new Set(nodes.map((node) => node.nodeId))
}
