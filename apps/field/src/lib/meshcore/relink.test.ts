// The Bluetooth and storage fakes load before the module under test.
import { ble, installFakeBeacon } from './fake-beacon.test-helpers'

import type { BleState } from 'react-native-ble-manager'
import { getDiagnosticLogEntries } from '../diagnostic-log'
import { type LinkState, connect, linkBeacon, removeBeacon, subscribeLink } from './beacon-link'

const ID = 'AA:BB:CC:DD:EE:FF'
let link: LinkState | null = null
// The beacon lines of the diagnostic log.
const log = () => getDiagnosticLogEntries(24).filter((e) => e.message.startsWith('[beacon]'))
const lines = () => log().map((e) => e.message.replace('[beacon] ', ''))

beforeEach(async () => {
	await installFakeBeacon()
	jest.useFakeTimers()
	subscribeLink((s) => {
		link = s
	})
})
afterEach(() => {
	jest.useRealTimers()
})

// Long enough for the beacon's answers, short of the first 2 s wait.
const run = () => jest.advanceTimersByTimeAsync(100)
async function linked() {
	const done = linkBeacon(ID)
	await run()
	await done
	ble.connect.mockClear()
}
const dropped = (status?: number) =>
	ble.onDisconnectPeripheral.mock.calls[0][0]({ peripheral: ID, status })
const bluetooth = (state: string) =>
	ble.onDidUpdateState.mock.calls[0][0]({ state: state as BleState })
const gattNull = () => Promise.reject('Connection failed to start: connectGatt returned null')

it('tries again after connectGatt returned null, then receives again', async () => {
	await linked()
	ble.connect.mockImplementationOnce(gattNull)
	dropped(8)
	await run()
	expect(ble.connect).toHaveBeenCalledTimes(1)
	expect(link).toMatchObject({ connected: false, linked: true })

	await jest.advanceTimersByTimeAsync(2000)
	expect(ble.connect).toHaveBeenCalledTimes(2)
	expect(link).toMatchObject({ connected: true })
	expect(lines()).toEqual(expect.arrayContaining(['disconnected 8', 'connected after 2 attempts']))
	expect(log().some((e) => e.level === 'warn')).toBe(true)
})

it('writes one error line for a streak of failures, waiting longer each time', async () => {
	await linked()
	ble.connect.mockImplementation(gattNull)
	dropped()
	for (const delay of [2000, 5000, 15_000, 30_000, 60_000, 60_000]) {
		await jest.advanceTimersByTimeAsync(delay - 1)
		const before = ble.connect.mock.calls.length
		await jest.advanceTimersByTimeAsync(1)
		expect(ble.connect.mock.calls.length).toBe(before + 1)
	}
	expect(log().filter((e) => e.level === 'warn')).toHaveLength(1)
	expect(JSON.stringify(log())).not.toContain('AA:BB')
})

it('waits while Bluetooth is off, and links again as soon as it is back on', async () => {
	await linked()
	bluetooth('off')
	dropped()
	await jest.advanceTimersByTimeAsync(120_000)
	expect(ble.connect).not.toHaveBeenCalled()
	expect(link).toMatchObject({ connected: false, bluetoothOff: true })

	bluetooth('on')
	await run()
	expect(ble.connect).toHaveBeenCalledTimes(1)
	expect(link).toMatchObject({ connected: true, bluetoothOff: false })
	expect(lines()).toEqual(expect.arrayContaining(['bluetooth off', 'bluetooth on']))
})

it('drops an attempt left from before Bluetooth went off, and starts a fresh one', async () => {
	await linked()
	ble.connect.mockImplementationOnce(() => new Promise<void>(() => undefined))
	dropped()
	bluetooth('off')
	ble.disconnect.mockClear()
	bluetooth('on')
	await jest.advanceTimersByTimeAsync(5100)
	expect(ble.disconnect).toHaveBeenCalledWith(ID)
	expect(ble.connect).toHaveBeenCalledTimes(2)
	expect(link).toMatchObject({ connected: true })
})

it('tries nothing more once the beacon is removed during a wait', async () => {
	await linked()
	ble.connect.mockImplementation(gattNull)
	dropped()
	await run()
	expect(ble.connect).toHaveBeenCalledTimes(1)
	await removeBeacon(false)
	await jest.advanceTimersByTimeAsync(300_000)
	expect(ble.connect).toHaveBeenCalledTimes(1)
})

it('starts one connection for two triggers at once, joined by « Relier »', async () => {
	await linked()
	let arrive: () => void = () => undefined
	ble.connect.mockImplementationOnce(
		() =>
			new Promise<void>((resolve) => {
				arrive = resolve
			}),
	)
	dropped()
	dropped()
	const tap = connect(ID)
	await run()
	expect(ble.connect).toHaveBeenCalledTimes(1)
	arrive()
	await run()
	await tap
	expect(link).toMatchObject({ connected: true })
	expect(ble.connect).toHaveBeenCalledTimes(1)
})

it('closes half a link before trying again', async () => {
	await linked()
	ble.startNotification.mockRejectedValueOnce('Notify failed')
	ble.disconnect.mockClear()
	dropped()
	await run()
	expect(ble.disconnect).toHaveBeenCalledWith(ID)
	expect(link).toMatchObject({ connected: false })
	await jest.advanceTimersByTimeAsync(2000)
	expect(link).toMatchObject({ connected: true })
})
