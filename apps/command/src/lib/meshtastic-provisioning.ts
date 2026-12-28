// The App PC provisioning assistant flow. Plug a beacon in over USB → read
// its nodeId → get/generate the Operation's Meshtastic channel (server, T4) → write the
// channel config onto the node → verify by reading it back → register the device in the
// registry (T3) and bind it to a Moyen. The same flow provisions a poste's *receiver* node
// from the same op channel (register/bind skipped for a receiver).
//
// This module is the pure, testable orchestration over injected deps. The actual Web Serial
// I/O (`@meshtastic/js`) is the device-QA seam (`MeshtasticProvisioner`) — reading/writing a
// real node can only be exercised on hardware.

// The channel config written to a node (the server returns this from `meshtasticChannel.getOrCreate`).
export interface ProvisioningChannelConfig {
	channelName: string
	positionPsk: string
	messagesPsk: string
}

// The device-QA seam over the plugged-in node.
export interface MeshtasticProvisioner {
	// Read the node's hardware id (the packet `from`, as the canonical `!8-hex` string).
	readNodeId(): Promise<string | null>
	// Write the op channel config (position + messages) onto the node.
	writeChannelConfig(config: ProvisioningChannelConfig): Promise<void>
	// Read the channel name back for verification.
	readChannelName(): Promise<string | null>
}

export type ProvisionOutcome =
	| { ok: true; nodeId: string; organizationTrackerId?: string }
	| { ok: false; error: 'no-node' | 'verify-failed' }

export interface ProvisionDeviceDeps {
	provisioner: MeshtasticProvisioner
	// Get/generate the op channel (→ trpc `meshtasticChannel.getOrCreate`).
	getChannel: () => Promise<ProvisioningChannelConfig>
	// Register the device in the registry and bind it to a Moyen (→ organizationTracker
	// create + bind). Omitted when provisioning a poste's receiver node (no Moyen binding).
	registerAndBind?: (nodeId: string) => Promise<{ organizationTrackerId: string }>
}

// Provision one node: read its id, write the op channel, verify the readback, and (for a
// beacon, not a receiver) register + bind it. A verify mismatch fails cleanly rather than
// leaving a half-configured node silently registered.
export async function provisionDevice(deps: ProvisionDeviceDeps): Promise<ProvisionOutcome> {
	const nodeId = await deps.provisioner.readNodeId()
	if (!nodeId) return { ok: false, error: 'no-node' }

	const channel = await deps.getChannel()
	await deps.provisioner.writeChannelConfig(channel)

	const readback = await deps.provisioner.readChannelName()
	if (readback !== channel.channelName) return { ok: false, error: 'verify-failed' }

	if (deps.registerAndBind) {
		const { organizationTrackerId } = await deps.registerAndBind(nodeId)
		return { ok: true, nodeId, organizationTrackerId }
	}
	return { ok: true, nodeId }
}

// Web Serial availability guard (Chromium-only, secure context) so the UI can gate the flow.
export function isWebSerialAvailable(): boolean {
	return typeof navigator !== 'undefined' && 'serial' in navigator
}

// device-QA: the real provisioner wraps `@meshtastic/js` over Web Serial —
//   const port = await navigator.serial.requestPort()
//   const connection = new SerialConnection(); await connection.connect({ port })
//   readNodeId → connection.myNodeInfo; writeChannelConfig → connection.setChannel(...) x2;
//   readChannelName → connection.getChannel(...). Only exercisable on hardware, so it's not
//   wired here; `openProvisioner` returns null until it is.
export async function openProvisioner(): Promise<MeshtasticProvisioner | null> {
	if (!isWebSerialAvailable()) return null
	return null
}
