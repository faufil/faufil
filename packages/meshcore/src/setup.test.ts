import { describe, expect, it } from 'vitest'

import type { BeaconInfo, CompanionClient } from './client'
import { operationNetwork } from './operation'
import { REGION_KEYS } from './radio'
import {
	type BeaconTarget,
	batteryStep,
	chooseChannelSlot,
	configureBeacon,
	decodeChannelKey,
	firmwareLabel,
	isBeaconReady,
	planSetup,
	removeOperationChannel,
	restoreBeacon,
	targetFromMission,
} from './setup'

const secret = new Uint8Array(16).fill(3)
const own = operationNetwork('own')
const pub = operationNetwork('public')
const target: BeaconTarget = {
	channelName: 'faufil-0a1b2c3d',
	channelSecret: secret,
	radio: own.radio,
	region: null,
}
const publicTarget: BeaconTarget = { ...target, radio: pub.radio, region: 'fr' }
const club = { index: 0, name: 'Club', secret: new Uint8Array(16).fill(1) }
const params = { manualAddContacts: 0, telemetryModes: 0, multiAcks: 0 }

// A beacon fresh from the public French network: public frequency, its position in adverts.
function beacon(patch: Partial<BeaconInfo> = {}): BeaconInfo {
	return {
		name: 'T1000',
		model: 'SenseCAP T1000-E',
		version: 'v1.19.0',
		protocolVersion: 14,
		millivolts: 3900,
		radio: { ...pub.radio },
		channels: [club, null, null],
		advertLocationShared: true,
		otherParams: params,
		defaultScope: null,
		...patch,
	}
}

function recorder() {
	const calls: [string, unknown][] = []
	const client = {
		setRadio: async (radio) => void calls.push(['radio', radio]),
		setDefaultScope: async (scope) => void calls.push(['scope', scope?.name ?? null]),
		setChannel: async (channel) => void calls.push(['channel', [channel.index, channel.name]]),
		setAdvertLocation: async (_p, shared) => void calls.push(['advert', shared]),
	} as Partial<CompanionClient> as CompanionClient
	return { client, calls }
}

describe('setting a beacon up for its Opération', () => {
	it('lists frequency, relay, channel and public position, in that order', () => {
		const plan = planSetup(beacon(), target)
		expect(plan.kind === 'ready' && plan.changes).toEqual([
			{ setting: 'frequency', from: 869_618, to: 869_495 },
			{ setting: 'relay', from: false, to: true },
			{ setting: 'channel', from: null, to: 'faufil-0a1b2c3d' },
			{ setting: 'publicPosition', from: true, to: false },
		])
		expect(plan).toMatchObject({
			saved: { radio: pub.radio, channelIndex: 1, channel: null, advertLocationShared: true },
		})
	})

	it('asks nothing of a beacon already set up', () => {
		const ready = beacon({
			radio: { ...own.radio },
			channels: [club, { index: 1, name: target.channelName, secret }, null],
			advertLocationShared: false,
		})
		expect(planSetup(ready, target)).toMatchObject({ kind: 'ready', changes: [] })
		expect(isBeaconReady(ready, target)).toBe(true)
		expect(isBeaconReady(beacon(), target)).toBe(false)
	})

	it('sets the region on the public network, relay off', () => {
		const plan = planSetup(beacon({ advertLocationShared: false }), publicTarget)
		expect(plan.kind === 'ready' && plan.changes).toEqual([
			{ setting: 'region', from: null, to: 'fr' },
			{ setting: 'channel', from: null, to: 'faufil-0a1b2c3d' },
		])
		expect(plan).toMatchObject({ scope: { name: '#fr', key: REGION_KEYS.fr } })
	})

	it('takes the region off when the Opération moves to its own network, and saves it', () => {
		const fr = { name: '#fr', key: REGION_KEYS.fr }
		const plan = planSetup(beacon({ defaultScope: fr }), target)
		expect(plan.kind === 'ready' && plan.changes.map((c) => c.setting)).toContain('region')
		expect(plan).toMatchObject({ saved: { defaultScope: fr } })
	})

	it('shows a frequency change when only the bandwidth differs', () => {
		const plan = planSetup(beacon({ radio: { ...own.radio, bandwidthHz: 250_000 } }), target)
		expect(plan.kind === 'ready' && plan.changes[0]).toEqual({
			setting: 'frequency',
			from: 869_495,
			to: 869_495,
		})
	})

	it('refuses a protocol older than 9, and the public network without a kept region', () => {
		expect(planSetup(beacon({ protocolVersion: 8, version: 'v1.8.0' }), target)).toEqual({
			kind: 'tooOld',
			version: 'v1.8.0',
		})
		const old = beacon({ defaultScope: 'unsupported' })
		expect(planSetup(old, publicTarget)).toMatchObject({ kind: 'tooOld' })
		expect(planSetup(old, target)).toMatchObject({ kind: 'ready' })
	})

	it('replaces the channel of an earlier Opération, and keeps the settings saved first', () => {
		const earlier = { index: 2, name: 'faufil-ffffffff', secret }
		const first = planSetup(beacon(), target)
		if (first.kind !== 'ready') throw new Error('expected ready')
		const plan = planSetup(beacon({ channels: [club, null, earlier] }), target, first.saved)
		expect(plan).toMatchObject({ channel: { index: 2 }, saved: first.saved })
	})

	it('takes the slot it has, then an earlier Opération, then an empty one, then the last', () => {
		const earlier = { index: 1, name: 'faufil-ffffffff', secret }
		expect(chooseChannelSlot([club, earlier, null], 'faufil-0a1b2c3d')).toBe(1)
		expect(chooseChannelSlot([club, null, null], 'faufil-0a1b2c3d')).toBe(1)
		expect(chooseChannelSlot([club, club], 'faufil-0a1b2c3d')).toBe(1)
		expect(
			chooseChannelSlot([{ ...club, name: target.channelName }, earlier], target.channelName),
		).toBe(0)
	})

	it('writes only what changes', async () => {
		const info = beacon({ radio: { ...own.radio } })
		const plan = planSetup(info, target)
		if (plan.kind !== 'ready') throw new Error('expected ready')
		const { client, calls } = recorder()
		await configureBeacon(client, info, plan)
		expect(calls).toEqual([
			['channel', [1, 'faufil-0a1b2c3d']],
			['advert', false],
		])
	})

	it('puts back the settings from before, and empties a slot it found empty', async () => {
		const first = planSetup(beacon({ defaultScope: { name: '#fr', key: REGION_KEYS.fr } }), target)
		if (first.kind !== 'ready') throw new Error('expected ready')
		const now = beacon({ radio: { ...own.radio }, advertLocationShared: false })
		const { client, calls } = recorder()
		await restoreBeacon(client, now, first.saved)
		expect(calls).toEqual([
			['radio', pub.radio],
			['scope', '#fr'],
			['channel', [1, '']],
			['advert', true],
		])
	})

	it('takes the Opération channel off, and only that', async () => {
		const { client, calls } = recorder()
		const info = beacon({ channels: [club, { index: 1, name: target.channelName, secret }] })
		expect(await removeOperationChannel(client, info)).toBe(true)
		expect(calls).toEqual([['channel', [1, '']]])
		expect(await removeOperationChannel(client, beacon())).toBe(false)
	})
})

describe('what the screens show', () => {
	it('rounds the battery estimate to 10 %', () => {
		expect(batteryStep(3900)).toBe(70)
		expect(batteryStep(4200)).toBe(100)
		expect(batteryStep(3300)).toBe(0)
		expect(batteryStep(null)).toBeNull()
	})

	it('names the firmware', () => {
		expect(firmwareLabel('v1.19.0')).toBe('MeshCore 1.19.0')
		expect(firmwareLabel('1.8.0')).toBe('MeshCore 1.8.0')
	})
})

describe('the channel from the mission context', () => {
	it('decodes the 16-byte key and keeps the region', () => {
		const key = Buffer.from(Uint8Array.from({ length: 16 }, (_, i) => i * 17)).toString('base64')
		expect(decodeChannelKey(key)).toEqual(Uint8Array.from({ length: 16 }, (_, i) => i * 17))
		expect(
			targetFromMission({
				channelName: 'faufil-1',
				channelKey: key,
				radio: pub.radio,
				meshcoreRegion: 'fr',
			}),
		).toMatchObject({ channelName: 'faufil-1', region: 'fr', radio: pub.radio })
		expect(() => decodeChannelKey('AAAA')).toThrow(RangeError)
		expect(() => decodeChannelKey('*'.repeat(24))).toThrow(RangeError)
	})
})
