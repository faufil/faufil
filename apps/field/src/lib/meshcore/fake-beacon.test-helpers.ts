// A MeshCore beacon behind the mocked Bluetooth module: answers what the app reads, and keeps
// what the app writes. Call installFakeBeacon() in `beforeEach`; the AsyncStorage fake comes
// with it.
import BleManager from 'react-native-ble-manager'

import { clearMockAsyncStorage } from '../async-storage-fake.test-helpers'
import { __resetDiagnosticLogForTests } from '../diagnostic-log'
import { removeBeacon } from './beacon-link'

export const ble = BleManager as jest.Mocked<typeof BleManager>
export const u32 = (v: number) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff]
export const text = (s: string, size: number) => [
	...Array.from(s, (c) => c.charCodeAt(0)),
	...new Array(size - s.length).fill(0),
]
const readU32 = (d: number[], at: number) =>
	(d[at] | (d[at + 1] << 8) | (d[at + 2] << 16) | (d[at + 3] << 24)) >>> 0
const readText = (d: number[]) =>
	String.fromCharCode(...d.slice(0, d.indexOf(0) === -1 ? d.length : d.indexOf(0)))

interface FakeChannel {
	name: string
	secret: number[]
}

// What the beacon holds. Out of the box: the French public network, its position in adverts.
export const beacon = {
	protocolVersion: 14,
	version: 'v1.19.0',
	radio: {
		frequencyKhz: 869618,
		bandwidthHz: 62500,
		spreadingFactor: 8,
		codingRate: 8,
		relay: false,
	},
	channels: [{ name: 'Public', secret: new Array(16).fill(1) }, null] as (FakeChannel | null)[],
	advert: 1,
	// null: no region; undefined: a firmware without the command.
	scope: null as { name: string; key: number[] } | null | undefined,
	inbox: [] as number[][],
}

function fresh() {
	beacon.protocolVersion = 14
	beacon.version = 'v1.19.0'
	beacon.radio = {
		frequencyKhz: 869618,
		bandwidthHz: 62500,
		spreadingFactor: 8,
		codingRate: 8,
		relay: false,
	}
	beacon.channels = [{ name: 'Public', secret: new Array(16).fill(1) }, null]
	beacon.advert = 1
	beacon.scope = null
	beacon.inbox = []
}

const selfInfo = () => [
	5,
	1,
	22,
	22,
	...new Array(40).fill(0),
	0,
	beacon.advert,
	0,
	0,
	...u32(beacon.radio.frequencyKhz),
	...u32(beacon.radio.bandwidthHz),
	beacon.radio.spreadingFactor,
	beacon.radio.codingRate,
	...Array.from('A', (c) => c.charCodeAt(0)),
]
const deviceInfo = () => [
	13,
	beacon.protocolVersion,
	50,
	beacon.channels.length,
	...u32(0),
	...text('', 12),
	...text('SenseCAP T1000-E', 40),
	...text(beacon.version, 20),
	beacon.radio.relay ? 1 : 0,
]
const ERROR = [1, 2]
const UNSUPPORTED = [1, 1]

function channelFrame(index: number) {
	const channel = beacon.channels[index]
	return channel ? [18, index, ...text(channel.name, 32), ...channel.secret] : ERROR
}

function scopeFrame() {
	if (beacon.scope === undefined) return UNSUPPORTED // a firmware older than the default scope
	return beacon.scope ? [28, ...text(beacon.scope.name, 31), ...beacon.scope.key] : [28]
}

// The writes the app makes, kept on the beacon.
const writes: Record<number, (d: number[]) => void> = {
	11: (d) => {
		beacon.radio = {
			frequencyKhz: readU32(d, 1),
			bandwidthHz: readU32(d, 5),
			spreadingFactor: d[9],
			codingRate: d[10],
			relay: d[11] === 1,
		}
	},
	32: (d) => {
		const name = readText(d.slice(2, 34))
		beacon.channels[d[1]] = name ? { name, secret: d.slice(34, 50) } : null
	},
	38: (d) => {
		beacon.advert = d[3]
	},
	63: (d) => {
		beacon.scope = d.length > 1 ? { name: readText(d.slice(1, 32)), key: d.slice(32, 48) } : null
	},
}

const answers: Record<number, (d: number[]) => number[][]> = {
	1: () => [[0x88, 1, 2], selfInfo()], // a radio-log push first: never taken as the answer
	22: () => [deviceInfo()],
	20: () => [[12, 0x10, 0x0f]],
	31: (d) => [channelFrame(d[1])],
	64: () => [scopeFrame()],
	10: () => [beacon.inbox.shift() ?? [10]],
}

let linkedId = ''
let notifyLinked: (value: number[]) => void = () => undefined
// A notification from the linked beacon.
export const notify = (value: number[]) => notifyLinked(value)

// What the app wrote, command by command.
export const written = () => ble.write.mock.calls.map(([, , , data]) => data[0])

export async function installFakeBeacon() {
	clearMockAsyncStorage()
	__resetDiagnosticLogForTests()
	await removeBeacon(false)
	fresh()
	ble.connect.mockImplementation(async (id) => {
		linkedId = id
	})
	ble.onDidUpdateValueForCharacteristic.mockImplementation((callback) => {
		notifyLinked = (value) =>
			callback({ value, peripheral: linkedId, characteristic: '', service: '' })
		return { remove: jest.fn() } as unknown as ReturnType<typeof ble.onStopScan>
	})
	ble.write.mockImplementation(async (_id, _s, _c, data) => {
		writes[data[0]]?.(data)
		const frames = answers[data[0]]?.(data) ?? [[0]]
		setTimeout(() => {
			for (const frame of frames) notify(frame)
		}, 0)
	})
	ble.write.mockClear()
}
