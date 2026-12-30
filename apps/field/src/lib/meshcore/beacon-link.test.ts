// The Bluetooth and storage fakes load before the module under test.
import { beacon, ble, installFakeBeacon, written } from './fake-beacon.test-helpers'

import { type BeaconTarget, operationNetwork } from '@faufil/meshcore'

import { clearMockAsyncStorage } from '../async-storage-fake.test-helpers'
import { getDiagnosticLogEntries } from '../diagnostic-log'
import {
	type LinkState,
	applyBeaconSetup,
	getLinkState,
	linkBeacon,
	planBeaconSetup,
	removeBeacon,
	resetBeaconLink,
	resumeLinkedBeacon,
	setBeaconTarget,
} from './beacon-link'
import { scrubAddresses } from './beacon-log'
import { readStoredBeacon } from './beacon-store'

const ID = 'AA:BB:CC:DD:EE:FF'
const secret = new Uint8Array(16).fill(3)
const own: BeaconTarget = {
	channelName: 'faufil-0a1b2c3d',
	channelSecret: secret,
	radio: operationNetwork('own').radio,
	region: null,
}
const publicNetwork: BeaconTarget = {
	...own,
	radio: operationNetwork('public').radio,
	region: 'fr',
}

beforeEach(async () => {
	await installFakeBeacon()
	setBeaconTarget(own)
})
afterAll(() => removeBeacon(false))

const settle = async () => {
	for (let i = 0; i < 30; i++) await new Promise((resolve) => setTimeout(resolve, 0))
}

async function setUp() {
	await linkBeacon(ID)
	const plan = await planBeaconSetup()
	if (plan?.kind !== 'ready') throw new Error('expected a plan')
	await applyBeaconSetup(plan)
	return plan
}

const dropped = () => ble.onDisconnectPeripheral.mock.calls[0][0]({ peripheral: ID, status: 8 })

it('shows what changes, then sets the beacon on our own network', async () => {
	await linkBeacon(ID)
	expect(getLinkState()).toMatchObject<Partial<LinkState>>({
		connected: true,
		name: 'SenseCAP T1000-E',
		batteryPercent: 60,
		ready: false,
		configured: false,
	})
	const plan = await planBeaconSetup()
	expect(plan?.kind === 'ready' && plan.changes.map((c) => c.setting)).toEqual([
		'frequency',
		'relay',
		'channel',
		'publicPosition',
	])
	if (plan?.kind !== 'ready') return
	await applyBeaconSetup(plan)
	expect(beacon.radio).toMatchObject({ frequencyKhz: 869495, relay: true })
	expect(beacon.channels[1]?.name).toBe('faufil-0a1b2c3d')
	expect(beacon.advert).toBe(0)
	expect(getLinkState()).toMatchObject({ ready: true, configured: true })
	expect((await readStoredBeacon()).saved?.[ID]).toMatchObject({ advertLocationShared: true })
})

it('asks nothing of a beacon already right', async () => {
	await setUp()
	await removeBeacon(false)
	await linkBeacon(ID)
	const plan = await planBeaconSetup()
	expect(plan).toMatchObject({ kind: 'ready', changes: [] })
})

it('follows a new channel and network without asking, then drops it once the Opération closes', async () => {
	await setUp()
	ble.write.mockClear()
	setBeaconTarget({ ...publicNetwork, channelName: 'faufil-99999999' })
	await settle()
	expect(beacon.channels[1]?.name).toBe('faufil-99999999')
	expect(beacon.radio).toMatchObject({ frequencyKhz: 869618, relay: false })
	expect(beacon.scope?.name).toBe('#fr')
	expect(getLinkState().ready).toBe(true)

	setBeaconTarget(null)
	await settle()
	expect(beacon.channels[1]).toBeNull()
})

it('changes nothing on a beacon linked but never set up', async () => {
	await linkBeacon(ID)
	ble.write.mockClear()
	setBeaconTarget({ ...own, channelName: 'faufil-99999999' })
	await settle()
	expect(written().filter((code) => [11, 32, 38, 63].includes(code))).toEqual([])
})

it('puts the earlier settings back, and says so when the beacon is out of reach', async () => {
	await setUp()
	const reachable = ble.connect.getMockImplementation()
	ble.connect.mockRejectedValue('not in reach')
	dropped()
	await settle()
	expect(await removeBeacon(true)).toBe('notInRange')
	expect(getLinkState().linked).toBe(true)

	if (reachable) ble.connect.mockImplementation(reachable)
	await linkBeacon(ID)
	expect(await removeBeacon(true)).toBe('done')
	expect(beacon.radio).toMatchObject({ frequencyKhz: 869618, relay: false })
	expect(beacon.channels).toEqual([{ name: 'Public', secret: new Array(16).fill(1) }, null])
	expect(beacon.advert).toBe(1)
	expect(getLinkState().linked).toBe(false)
	expect((await readStoredBeacon()).saved?.[ID]).toBeUndefined()
})

it('forgets the beacon after a local wipe: no reconnect, nothing written for the next account', async () => {
	await setUp()
	clearMockAsyncStorage()
	await resetBeaconLink()
	expect(getLinkState()).toMatchObject({ linked: false, connected: false, configured: false })
	expect(ble.disconnect).toHaveBeenCalledWith(ID)

	ble.connect.mockClear()
	ble.write.mockClear()
	dropped()
	await settle()
	setBeaconTarget({ ...publicNetwork, channelName: 'faufil-99999999' })
	await settle()
	expect(ble.connect).not.toHaveBeenCalled()
	expect(ble.write).not.toHaveBeenCalled()
	expect(beacon.channels[1]?.name).toBe('faufil-0a1b2c3d')
	expect(await readStoredBeacon()).toEqual({})
})

it('refuses the public network on a firmware that cannot keep a region', async () => {
	beacon.scope = undefined
	setBeaconTarget(publicNetwork)
	await linkBeacon(ID)
	expect(await planBeaconSetup()).toMatchObject({ kind: 'tooOld', version: 'v1.19.0' })
	expect(getLinkState()).toMatchObject({ tooOld: true, ready: false })
})

it('remembers since when the beacon is out of reach, across a restart', async () => {
	await setUp()
	ble.connect.mockRejectedValue('not in reach')
	dropped()
	await settle()
	const { disconnectedAt } = getLinkState()
	expect(disconnectedAt).toEqual(expect.any(Number))
	expect(await readStoredBeacon()).toMatchObject({
		beaconId: ID,
		disconnectedAt,
		batteryPercent: 60,
	})
	await resumeLinkedBeacon()
	expect(getLinkState()).toMatchObject({
		linked: true,
		connected: false,
		disconnectedAt,
		configured: true,
	})
})

it('keeps the beacon address out of the diagnostic log', async () => {
	ble.connect.mockRejectedValueOnce(`Peripheral ${ID} not found`)
	await expect(linkBeacon(ID)).rejects.toBeDefined()
	expect(JSON.stringify(getDiagnosticLogEntries(1))).not.toContain('AA:BB')
	expect(scrubAddresses('Device 1B4E28BA-2FA1-11D2-883F-0016D3CCA427 lost')).toBe(
		'Device <beacon> lost',
	)
})
