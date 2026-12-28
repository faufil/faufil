import { generateKeyPairSync } from 'node:crypto'
import { describe, expect, it } from 'vitest'

import { activePushChannels, pushTransportsFromEnv } from './transports'

// A throwaway EC P-256 key in PKCS8 PEM — the same shape as an Apple `.p8` auth key.
const { privateKey } = generateKeyPairSync('ec', {
	namedCurve: 'P-256',
	privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
	publicKeyEncoding: { type: 'spki', format: 'pem' },
})

const apnsEnv = {
	APNS_KEY_P8: privateKey,
	APNS_KEY_ID: 'KEY123',
	APNS_TEAM_ID: 'TEAM123',
	APNS_BUNDLE_ID: 'com.navisfield',
	APNS_PRODUCTION: 'true',
} as NodeJS.ProcessEnv

describe('pushTransportsFromEnv (managed-tier gating)', () => {
	it('registers only ntfy/UnifiedPush when no APNs config is present (self-hosted)', () => {
		const transports = pushTransportsFromEnv({} as NodeJS.ProcessEnv)
		expect(transports.map((t) => t.channel)).toEqual(['unifiedpush'])
	})

	it('adds the APNs transport when the managed-tier config is present', () => {
		const transports = pushTransportsFromEnv(apnsEnv)
		expect(transports.map((t) => t.channel).sort()).toEqual(['apns', 'unifiedpush'])
	})
})

// The same env-gated set the dispatcher runs with, is what
// `device.pushChannels` announces: a client must never register an address on a channel
// this deployment can't actually deliver on.
describe('activePushChannels', () => {
	it('mirrors pushTransportsFromEnv — unifiedpush only, no APNs config', () => {
		expect(activePushChannels({} as NodeJS.ProcessEnv)).toEqual(['unifiedpush'])
	})

	it('mirrors pushTransportsFromEnv — both channels once APNs is configured', () => {
		expect(activePushChannels(apnsEnv).sort()).toEqual(['apns', 'unifiedpush'])
	})
})
