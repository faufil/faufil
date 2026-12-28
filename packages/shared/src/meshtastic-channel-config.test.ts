import { describe, expect, it } from 'vitest'

import { generateMeshtasticChannelConfig, generateMeshtasticPsk } from './meshtastic-channel-config'

describe('generateMeshtasticPsk', () => {
	it('is a 256-bit key, base64-encoded (32 bytes)', () => {
		const psk = generateMeshtasticPsk()
		expect(Buffer.from(psk, 'base64')).toHaveLength(32)
	})

	it('is different every time', () => {
		expect(generateMeshtasticPsk()).not.toBe(generateMeshtasticPsk())
	})
})

describe('generateMeshtasticChannelConfig', () => {
	it('generates a short channel name plus two distinct PSKs (position + messages)', () => {
		const config = generateMeshtasticChannelConfig()
		expect(config.channelName).toMatch(/^nv-[0-9a-f]{6}$/)
		expect(config.channelName.length).toBeLessThanOrEqual(11) // Meshtastic channel-name limit
		expect(Buffer.from(config.positionPsk, 'base64')).toHaveLength(32)
		expect(Buffer.from(config.messagesPsk, 'base64')).toHaveLength(32)
		expect(config.positionPsk).not.toBe(config.messagesPsk)
	})
})
