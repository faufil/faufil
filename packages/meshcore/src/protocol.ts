// The MeshCore « companion » protocol, bytes to objects and back. Pure, so it is
// tested without a phone. Sources: docs.meshcore.io/companion_protocol and
// examples/companion_radio/MyMesh.cpp of meshcore-dev/MeshCore (MIT). Integers are little-endian.
// Over Bluetooth one write, or one notification, carries exactly one frame.

export const MESHCORE_SERVICE_UUID = '6E400001-B5A3-F393-E0A9-E50E24DCCA9E'
export const MESHCORE_RX_UUID = '6E400002-B5A3-F393-E0A9-E50E24DCCA9E' // the app writes
export const MESHCORE_TX_UUID = '6E400003-B5A3-F393-E0A9-E50E24DCCA9E' // the beacon notifies
// A beacon running Meshtastic: found by the search, so the app can say to install MeshCore.
export const MESHTASTIC_SERVICE_UUID = '6BA1B218-15A8-461F-9FA8-5DCAE273EAFD'

// DEVICE_INFO byte 80 (client relay) exists from version 9 on.
export const MIN_PROTOCOL_VERSION = 9
// The radio side refuses more (MAX_CHANNEL_DATA_LENGTH is 167, but 166 and 167 fail on air).
export const MAX_CHANNEL_DATA_LENGTH = 165

const CMD = {
	appStart: 1,
	syncNextMessage: 10,
	setRadioParams: 11,
	getBattery: 20,
	deviceQuery: 22,
	getChannel: 31,
	setChannel: 32,
	// Contacts added by hand, telemetry, whether adverts carry the position, multiple acks.
	setOtherParams: 38,
	// The flood scope (« région ») of what the beacon sends. Not kept across a restart.
	setFloodScopeKey: 54,
	sendChannelData: 62,
	// The region kept by the beacon across restarts, and how to read it back.
	setDefaultFloodScope: 63,
	getDefaultFloodScope: 64,
} as const

const RESP = {
	ok: 0,
	error: 1,
	selfInfo: 5,
	noMoreMessages: 10,
	battery: 12,
	deviceInfo: 13,
	channel: 18,
	channelData: 27,
	defaultFloodScope: 28,
	messagesWaiting: 0x83,
} as const

const FLOOD = 0xff
const CHANNEL_NAME_BYTES = 32
export const CHANNEL_SECRET_BYTES = 16
export const REGION_KEY_BYTES = 16
// The firmware keeps 31 bytes for the default region's name, terminating zero included.
const SCOPE_NAME_BYTES = 31
// ADVERT_LOC_NONE and ADVERT_LOC_SHARE of the firmware's NodePrefs.
const ADVERT_LOC_NONE = 0
const ADVERT_LOC_SHARE = 1

export interface RadioSettings {
	frequencyKhz: number
	bandwidthHz: number
	spreadingFactor: number
	codingRate: number
	relay: boolean
}

// What SET_OTHER_PARAMS writes besides the advert position: read first, written back as is.
export interface OtherParams {
	manualAddContacts: number
	telemetryModes: number
	multiAcks: number
}

// A region kept by the beacon: the key is what the radio uses, the name is only shown.
export interface Scope {
	name: string
	key: Uint8Array
}

export interface Channel {
	index: number
	name: string
	secret: Uint8Array
}

export type Frame =
	| { kind: 'ok' }
	| { kind: 'error'; code: number }
	| {
			kind: 'selfInfo'
			name: string
			txPower: number
			radio: Omit<RadioSettings, 'relay'>
			// Whether an advert carries the beacon's position, readable by anyone around.
			advertLocationShared: boolean
			otherParams: OtherParams
	  }
	| {
			kind: 'deviceInfo'
			protocolVersion: number
			maxChannels: number
			build: string
			model: string
			version: string
			// Absent before version 9.
			relay: boolean | null
	  }
	| { kind: 'battery'; millivolts: number }
	| { kind: 'channel'; channel: Channel }
	| { kind: 'channelData'; channelIndex: number; hops: number; dataType: number; data: Uint8Array }
	| { kind: 'noMoreMessages' }
	| { kind: 'defaultFloodScope'; scope: Scope | null }
	| { kind: 'messagesWaiting' }
	// A frame this module does not read (contacts, adverts, radio log...): ignored by the caller.
	| { kind: 'other'; code: number }
	| { kind: 'truncated'; code: number }

const encoder = new TextEncoder()
// Hermes has TextEncoder but not always TextDecoder. Invalid UTF-8 falls back to one char per byte.
const decoder = {
	decode(bytes: Uint8Array): string {
		const escaped = Array.from(bytes, (byte) => `%${byte.toString(16).padStart(2, '0')}`).join('')
		try {
			return decodeURIComponent(escaped)
		} catch {
			return String.fromCharCode(...bytes)
		}
	},
}

function u32(value: number): number[] {
	return [value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff]
}

function readU16(bytes: Uint8Array, offset: number): number {
	return bytes[offset] | (bytes[offset + 1] << 8)
}

function readU32(bytes: Uint8Array, offset: number): number {
	return (readU16(bytes, offset) | (readU16(bytes, offset + 2) << 16)) >>> 0
}

// A fixed-width, zero-padded string field.
function readText(bytes: Uint8Array, start: number, end: number): string {
	const field = bytes.subarray(start, end)
	const zero = field.indexOf(0)
	return decoder.decode(zero === -1 ? field : field.subarray(0, zero))
}

function fixed(text: string, size: number): number[] {
	const out = new Array<number>(size).fill(0)
	// Keeps one zero byte: the firmware copies the name with strncpy.
	encoder
		.encode(text)
		.subarray(0, size - 1)
		.forEach((byte, i) => {
			out[i] = byte
		})
	return out
}

export const encode = {
	appStart: (appName: string) =>
		Uint8Array.from([CMD.appStart, 0, 0, 0, 0, 0, 0, 0, ...encoder.encode(appName)]),
	// 3: the frame versions this app reads (CHANNEL_DATA_RECV with its signal byte).
	deviceQuery: () => Uint8Array.from([CMD.deviceQuery, 3]),
	getBattery: () => Uint8Array.from([CMD.getBattery]),
	syncNextMessage: () => Uint8Array.from([CMD.syncNextMessage]),
	getChannel: (index: number) => Uint8Array.from([CMD.getChannel, index]),
	setChannel: ({ index, name, secret }: Channel) => {
		if (secret.length !== CHANNEL_SECRET_BYTES)
			throw new RangeError(`channel secret must be ${CHANNEL_SECRET_BYTES} bytes`)
		return Uint8Array.from([CMD.setChannel, index, ...fixed(name, CHANNEL_NAME_BYTES), ...secret])
	},
	setRadio: (radio: RadioSettings) =>
		Uint8Array.from([
			CMD.setRadioParams,
			...u32(radio.frequencyKhz),
			...u32(radio.bandwidthHz),
			radio.spreadingFactor,
			radio.codingRate,
			radio.relay ? 1 : 0,
		]),
	// Whether adverts carry the position, the other values written back as they were read.
	setOtherParams: (params: OtherParams, advertLocationShared: boolean) =>
		Uint8Array.from([
			CMD.setOtherParams,
			params.manualAddContacts,
			params.telemetryModes,
			advertLocationShared ? ADVERT_LOC_SHARE : ADVERT_LOC_NONE,
			params.multiAcks,
		]),
	// The region kept across restarts; the code byte alone takes it off.
	setDefaultFloodScope: (scope: Scope | null) => {
		if (!scope) return Uint8Array.from([CMD.setDefaultFloodScope])
		if (scope.key.length !== REGION_KEY_BYTES)
			throw new RangeError(`region key must be ${REGION_KEY_BYTES} bytes`)
		if (scope.name.length === 0) throw new RangeError('region name is empty')
		return Uint8Array.from([
			CMD.setDefaultFloodScope,
			...fixed(scope.name, SCOPE_NAME_BYTES),
			...scope.key,
		])
	},
	getDefaultFloodScope: () => Uint8Array.from([CMD.getDefaultFloodScope]),
	// A key sets the region of every flooded packet, null takes it off (version 8 and up).
	setFloodScope: (key: Uint8Array | null) => {
		if (key && key.length !== REGION_KEY_BYTES)
			throw new RangeError(`region key must be ${REGION_KEY_BYTES} bytes`)
		return Uint8Array.from([CMD.setFloodScopeKey, 0, ...(key ?? [])])
	},
	// Flooded, so every beacon on the channel relays it.
	channelData: (channelIndex: number, dataType: number, data: Uint8Array) => {
		if (data.length > MAX_CHANNEL_DATA_LENGTH)
			throw new RangeError(`channel data over ${MAX_CHANNEL_DATA_LENGTH} bytes`)
		return Uint8Array.from([
			CMD.sendChannelData,
			channelIndex,
			FLOOD,
			dataType & 0xff,
			dataType >> 8,
			...data,
		])
	},
}

// Minimum length of each frame this module reads, code byte included.
const MIN_LENGTH: Record<number, number> = {
	[RESP.selfInfo]: 58,
	[RESP.battery]: 3,
	[RESP.deviceInfo]: 80,
	[RESP.channel]: 50,
	[RESP.channelData]: 9,
}

export function decode(bytes: Uint8Array): Frame {
	const code = bytes[0]
	if (code === undefined) return { kind: 'truncated', code: -1 }
	if (bytes.length < (MIN_LENGTH[code] ?? 1)) return { kind: 'truncated', code }
	switch (code) {
		case RESP.ok:
			return { kind: 'ok' }
		case RESP.error:
			// The code byte is optional: 0 when absent.
			return { kind: 'error', code: bytes[1] ?? 0 }
		case RESP.selfInfo:
			return {
				kind: 'selfInfo',
				txPower: bytes[2],
				radio: {
					frequencyKhz: readU32(bytes, 48),
					bandwidthHz: readU32(bytes, 52),
					spreadingFactor: bytes[56],
					codingRate: bytes[57],
				},
				name: decoder.decode(bytes.subarray(58)),
				advertLocationShared: bytes[45] === ADVERT_LOC_SHARE,
				otherParams: {
					manualAddContacts: bytes[47],
					telemetryModes: bytes[46],
					multiAcks: bytes[44],
				},
			}
		case RESP.noMoreMessages:
			return { kind: 'noMoreMessages' }
		case RESP.battery:
			return { kind: 'battery', millivolts: readU16(bytes, 1) }
		case RESP.deviceInfo:
			return {
				kind: 'deviceInfo',
				protocolVersion: bytes[1],
				maxChannels: bytes[3],
				build: readText(bytes, 8, 20),
				model: readText(bytes, 20, 60),
				version: readText(bytes, 60, 80),
				relay: bytes.length > 80 ? bytes[80] !== 0 : null,
			}
		case RESP.channel:
			return {
				kind: 'channel',
				channel: { index: bytes[1], name: readText(bytes, 2, 34), secret: bytes.slice(34, 50) },
			}
		case RESP.channelData: {
			const length = bytes[8]
			if (bytes.length < 9 + length) return { kind: 'truncated', code }
			return {
				kind: 'channelData',
				channelIndex: bytes[4],
				// 0xFF: heard directly. Otherwise the low 6 bits count the relays.
				hops: bytes[5] === FLOOD ? 0 : bytes[5] & 0x3f,
				dataType: readU16(bytes, 6),
				data: bytes.slice(9, 9 + length),
			}
		}
		case RESP.defaultFloodScope:
			// The code byte alone: no region.
			return bytes.length < 1 + SCOPE_NAME_BYTES + REGION_KEY_BYTES
				? { kind: 'defaultFloodScope', scope: null }
				: {
						kind: 'defaultFloodScope',
						scope: {
							name: readText(bytes, 1, 1 + SCOPE_NAME_BYTES),
							key: bytes.slice(1 + SCOPE_NAME_BYTES, 1 + SCOPE_NAME_BYTES + REGION_KEY_BYTES),
						},
					}
		case RESP.messagesWaiting:
			return { kind: 'messagesWaiting' }
		default:
			return { kind: 'other', code }
	}
}
