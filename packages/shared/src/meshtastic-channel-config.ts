// Generation of an Operation's Meshtastic channel config: the channel name +
// the two pre-shared keys (position + messages) every beacon on the Operation and every
// poste's receiver node share. Generated once at the first private provisioning (T4) and
// stored server-side, gated — the PSK is the channel key, so it's sensitive (see the router).
// Pure over `node:crypto` randomness so the format is unit-testable.
import { randomBytes } from 'node:crypto'

export interface MeshtasticChannelConfig {
	channelName: string
	positionPsk: string
	messagesPsk: string
}

// A Meshtastic channel PSK is a 256-bit key. Meshtastic transports it base64-encoded (32
// bytes → a 44-char base64 string), which is what `@meshtastic/js` expects when writing the
// channel to a node.
export function generateMeshtasticPsk(): string {
	return randomBytes(32).toString('base64')
}

// Two channels are provisioned — position + messages — though Faufil consumes only
// the position for now (the messages channel is a deferred epic). The channel name is a short
// opaque id (well under Meshtastic's ~11-char channel-name limit) so it carries no
// operational meaning that could leak on the mesh.
export function generateMeshtasticChannelConfig(): MeshtasticChannelConfig {
	return {
		channelName: `nv-${randomBytes(3).toString('hex')}`,
		positionPsk: generateMeshtasticPsk(),
		messagesPsk: generateMeshtasticPsk(),
	}
}
