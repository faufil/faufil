import { describe, expect, it } from 'vitest'

import {
	type MeshtasticProvisioner,
	type ProvisioningChannelConfig,
	provisionDevice,
} from './meshtastic-provisioning'

const channel: ProvisioningChannelConfig = {
	channelName: 'nv-abc123',
	positionPsk: 'cG9z',
	messagesPsk: 'bXNn',
}

// A provisioner that reports a node id and echoes whatever channel it was told to write when
// read back — the happy hardware path.
function goodProvisioner(nodeId: string | null): MeshtasticProvisioner {
	let written: ProvisioningChannelConfig | null = null
	return {
		readNodeId: async () => nodeId,
		writeChannelConfig: async (config) => {
			written = config
		},
		readChannelName: async () => written?.channelName ?? null,
	}
}

describe('provisionDevice', () => {
	it('reads the node, writes the op channel, verifies, then registers + binds a beacon', async () => {
		const registered: string[] = []
		const outcome = await provisionDevice({
			provisioner: goodProvisioner('!0a1b2c3d'),
			getChannel: async () => channel,
			registerAndBind: async (nodeId) => {
				registered.push(nodeId)
				return { organizationTrackerId: 'ot-1' }
			},
		})
		expect(outcome).toEqual({ ok: true, nodeId: '!0a1b2c3d', organizationTrackerId: 'ot-1' })
		expect(registered).toEqual(['!0a1b2c3d'])
	})

	it('provisions a receiver node (no register/bind) when registerAndBind is omitted', async () => {
		const outcome = await provisionDevice({
			provisioner: goodProvisioner('!receiver'),
			getChannel: async () => channel,
		})
		expect(outcome).toEqual({ ok: true, nodeId: '!receiver' })
	})

	it('fails cleanly when no node is connected', async () => {
		const outcome = await provisionDevice({
			provisioner: goodProvisioner(null),
			getChannel: async () => {
				throw new Error('should not fetch a channel without a node')
			},
		})
		expect(outcome).toEqual({ ok: false, error: 'no-node' })
	})

	it('fails verification (and does not register) when the readback channel differs', async () => {
		const registered: string[] = []
		const provisioner: MeshtasticProvisioner = {
			readNodeId: async () => '!node',
			writeChannelConfig: async () => {},
			readChannelName: async () => 'nv-WRONG',
		}
		const outcome = await provisionDevice({
			provisioner,
			getChannel: async () => channel,
			registerAndBind: async (nodeId) => {
				registered.push(nodeId)
				return { organizationTrackerId: 'ot-x' }
			},
		})
		expect(outcome).toEqual({ ok: false, error: 'verify-failed' })
		expect(registered).toHaveLength(0)
	})
})
