// Talks to one beacon through a byte pipe. The phone side (Bluetooth) only
// moves bytes: it calls `send` for a frame to write and `receive` for each notification.
import {
	type Channel,
	type Frame,
	type OtherParams,
	type RadioSettings,
	type Scope,
	decode,
	encode,
} from './protocol'

export interface BeaconTransport {
	send(bytes: Uint8Array): Promise<void>
}

export interface BeaconInfo {
	name: string
	model: string
	version: string
	protocolVersion: number
	millivolts: number | null
	radio: RadioSettings
	channels: (Channel | null)[]
	advertLocationShared: boolean
	otherParams: OtherParams
	// The region kept across restarts. 'unsupported': the firmware has no such command.
	defaultScope: Scope | null | 'unsupported'
}

export type ChannelDataFrame = Extract<Frame, { kind: 'channelData' }>

export interface ClientOptions {
	timeoutMs?: number
	// Each channel message the beacon kept, read once it signals it has some.
	onChannelData?: (frame: ChannelDataFrame) => void
	// A notification shorter than its frame: logged by the caller, never an answer.
	onTruncated?: (code: number) => void
}

type Kind = Frame['kind']
type FrameOf<K extends Kind> = Extract<Frame, { kind: K }>

export interface CompanionClient {
	receive(bytes: Uint8Array): void
	readInfo(appName: string): Promise<BeaconInfo>
	readMillivolts(): Promise<number | null>
	setRadio(radio: RadioSettings): Promise<void>
	setChannel(channel: Channel): Promise<void>
	setRegion(key: Uint8Array | null): Promise<void>
	setDefaultScope(scope: Scope | null): Promise<void>
	setAdvertLocation(params: OtherParams, shared: boolean): Promise<void>
	sendChannelData(channelIndex: number, dataType: number, data: Uint8Array): Promise<void>
	drainMessages(): Promise<void>
}

const SCOPE_READ_TIMEOUT_MS = 1000

export function createCompanionClient(
	transport: BeaconTransport,
	{ timeoutMs = 5000, onChannelData, onTruncated }: ClientOptions = {},
): CompanionClient {
	let pending: { accepts: readonly Kind[]; resolve: (frame: Frame) => void } | null = null
	let queue: Promise<unknown> = Promise.resolve()
	let draining = false
	let drainAgain = false

	// One command at a time, each waiting for its own answer, as the protocol asks. Only a frame
	// of an accepted kind (or an error) answers it: a late answer to a timed-out command is dropped.
	function request(
		bytes: Uint8Array,
		accepts: readonly Kind[],
		waitMs = timeoutMs,
	): Promise<Frame> {
		const run = queue.then(
			() =>
				new Promise<Frame>((resolve, reject) => {
					const timer = setTimeout(() => {
						pending = null
						reject(new Error(`timeout on command ${bytes[0]}`))
					}, waitMs)
					pending = {
						accepts,
						resolve: (frame) => {
							clearTimeout(timer)
							resolve(frame)
						},
					}
					transport.send(bytes).catch((error: unknown) => {
						clearTimeout(timer)
						pending = null
						reject(error)
					})
				}),
		)
		queue = run.catch(() => undefined)
		return run
	}

	async function expectFrame<K extends Kind>(bytes: Uint8Array, kind: K): Promise<FrameOf<K>> {
		const frame = await request(bytes, [kind])
		if (frame.kind !== kind)
			throw new Error(
				`expected ${kind}, got ${frame.kind}${frame.kind === 'error' ? ` ${frame.code}` : ''}`,
			)
		return frame as FrameOf<K>
	}

	async function drainOnce() {
		for (;;) {
			const frame = await request(encode.syncNextMessage(), [
				'channelData',
				'noMoreMessages',
				'other',
			]).catch(() => null)
			if (!frame || frame.kind === 'noMoreMessages') return
			if (frame.kind === 'channelData') onChannelData?.(frame)
		}
	}

	// One drain at a time: a signal arriving during a drain only asks for one more pass.
	async function drainMessages() {
		if (draining) {
			drainAgain = true
			return
		}
		draining = true
		try {
			do {
				drainAgain = false
				await drainOnce()
			} while (drainAgain)
		} finally {
			draining = false
		}
	}

	function receive(bytes: Uint8Array) {
		const frame = decode(bytes)
		if (frame.kind === 'messagesWaiting') {
			void drainMessages()
			return
		}
		if (frame.kind === 'truncated') {
			onTruncated?.(frame.code)
			return
		}
		// Adverts and radio logs (0x80 and up) are pushes, never an answer.
		if (frame.kind === 'other' && frame.code >= 0x80) return
		if (!pending || (frame.kind !== 'error' && !pending.accepts.includes(frame.kind))) return
		const { resolve } = pending
		pending = null
		resolve(frame)
	}

	async function readInfo(appName: string): Promise<BeaconInfo> {
		const self = await expectFrame(encode.appStart(appName), 'selfInfo')
		const device = await expectFrame(encode.deviceQuery(), 'deviceInfo')
		const battery = await request(encode.getBattery(), ['battery'])
		const channels: (Channel | null)[] = []
		for (let i = 0; i < device.maxChannels; i++) {
			const frame = await request(encode.getChannel(i), ['channel'])
			channels.push(frame.kind === 'channel' ? frame.channel : null)
		}
		// A firmware older than the default scope answers this command with an error. A short wait
		// covers one that stays silent, so it does not add the full timeout to every link.
		const scope = await request(
			encode.getDefaultFloodScope(),
			['defaultFloodScope'],
			Math.min(timeoutMs, SCOPE_READ_TIMEOUT_MS),
		).catch(() => null)
		return {
			name: self.name,
			model: device.model,
			version: device.version,
			protocolVersion: device.protocolVersion,
			millivolts: battery.kind === 'battery' ? battery.millivolts : null,
			radio: { ...self.radio, relay: device.relay ?? false },
			channels,
			advertLocationShared: self.advertLocationShared,
			otherParams: self.otherParams,
			defaultScope: scope?.kind === 'defaultFloodScope' ? scope.scope : 'unsupported',
		}
	}

	async function readMillivolts(): Promise<number | null> {
		const frame = await request(encode.getBattery(), ['battery'])
		return frame.kind === 'battery' ? frame.millivolts : null
	}

	return {
		receive,
		readInfo,
		readMillivolts,
		drainMessages,
		setRadio: async (radio) => void (await expectFrame(encode.setRadio(radio), 'ok')),
		setChannel: async (channel) => void (await expectFrame(encode.setChannel(channel), 'ok')),
		setRegion: async (key) => void (await expectFrame(encode.setFloodScope(key), 'ok')),
		setDefaultScope: async (scope) =>
			void (await expectFrame(encode.setDefaultFloodScope(scope), 'ok')),
		setAdvertLocation: async (params, shared) =>
			void (await expectFrame(encode.setOtherParams(params, shared), 'ok')),
		sendChannelData: async (index, type, data) =>
			void (await expectFrame(encode.channelData(index, type, data), 'ok')),
	}
}
