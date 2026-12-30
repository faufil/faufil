// Putting a beacon on its Opération: what it has against what the Opération wants, the changes
// shown before writing, the writes themselves, and the settings it had before, to put back.
import { estimateBatteryPercent } from './battery'
import type { BeaconInfo, CompanionClient } from './client'
import { CHANNEL_NAME_PREFIX } from './operation'
import {
	CHANNEL_SECRET_BYTES,
	type Channel,
	MIN_PROTOCOL_VERSION,
	type RadioSettings,
	type Scope,
} from './protocol'
import { regionKey } from './radio'

// What the Opération wants on the beacon, from the mission context.
export interface BeaconTarget {
	channelName: string
	channelSecret: Uint8Array
	radio: RadioSettings
	// The MeshCore region on the public network, null on our own.
	region: string | null
}

// What the beacon had before Faufil first wrote to it, kept on the phone.
export interface SavedBeaconSettings {
	radio: RadioSettings
	// The slot the Opération's channel takes, and what it held (null: empty).
	channelIndex: number
	channel: Channel | null
	advertLocationShared: boolean
	// Null: no region, or a firmware that has none.
	defaultScope: Scope | null
}

// In the order the screen lists them. Bandwidth, spreading factor and coding rate are written
// with the frequency and shown with it.
export type SetupChange =
	| { setting: 'frequency'; from: number; to: number }
	| { setting: 'relay'; from: boolean; to: boolean }
	| { setting: 'region'; from: string | null; to: string | null }
	| { setting: 'channel'; from: string | null; to: string }
	| { setting: 'publicPosition'; from: boolean; to: boolean }

export type SetupPlan =
	| { kind: 'tooOld'; version: string }
	| {
			kind: 'ready'
			changes: SetupChange[]
			radio: RadioSettings
			scope: Scope | null
			channel: Channel
			saved: SavedBeaconSettings
	  }

// The name the beacon keeps with a region, the way MeshCore writes regions.
export function scopeFor(region: string | null): Scope | null {
	const key = regionKey(region)
	return region === null || key === null ? null : { name: `#${region}`, key }
}

export function regionName(scope: Scope | null): string | null {
	return scope ? scope.name.replace(/^#/, '') : null
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
	return a.length === b.length && a.every((byte, i) => byte === b[i])
}

function sameScope(a: Scope | null, b: Scope | null): boolean {
	return a === null || b === null ? a === b : sameBytes(a.key, b.key)
}

const isFaufilChannel = (channel: Channel | null) =>
	channel?.name.startsWith(CHANNEL_NAME_PREFIX) ?? false

// The slot that already has the channel, else the one of an earlier Opération, else the first
// empty one, else the last.
export function chooseChannelSlot(channels: (Channel | null)[], channelName: string): number {
	const same = channels.findIndex((c) => c?.name === channelName)
	if (same !== -1) return same
	const earlier = channels.findIndex(isFaufilChannel)
	if (earlier !== -1) return earlier
	const empty = channels.findIndex((c) => c === null || c.name === '')
	return empty !== -1 ? empty : channels.length - 1
}

function radioChanges(current: RadioSettings, target: RadioSettings): SetupChange[] {
	const changes: SetupChange[] = []
	const tuned =
		current.frequencyKhz === target.frequencyKhz &&
		current.bandwidthHz === target.bandwidthHz &&
		current.spreadingFactor === target.spreadingFactor &&
		current.codingRate === target.codingRate
	if (!tuned)
		changes.push({ setting: 'frequency', from: current.frequencyKhz, to: target.frequencyKhz })
	if (current.relay !== target.relay)
		changes.push({ setting: 'relay', from: current.relay, to: target.relay })
	return changes
}

// `saved`: what an earlier setup kept. The settings from before are the ones saved first.
export function planSetup(
	info: BeaconInfo,
	target: BeaconTarget,
	saved?: SavedBeaconSettings,
): SetupPlan {
	const scope = scopeFor(target.region)
	// The public network needs the region kept across restarts, so a firmware that has it.
	const scopeMissing = info.defaultScope === 'unsupported' && scope !== null
	if (info.protocolVersion < MIN_PROTOCOL_VERSION || scopeMissing) {
		return { kind: 'tooOld', version: info.version }
	}
	const currentScope = info.defaultScope === 'unsupported' ? null : info.defaultScope
	const index = chooseChannelSlot(info.channels, target.channelName)
	const slot = info.channels[index] ?? null
	const channel = { index, name: target.channelName, secret: target.channelSecret }
	const changes = radioChanges(info.radio, target.radio)
	if (!sameScope(currentScope, scope))
		changes.push({ setting: 'region', from: regionName(currentScope), to: regionName(scope) })
	const channelSet = slot?.name === channel.name && sameBytes(slot.secret, channel.secret)
	if (!channelSet)
		changes.push({ setting: 'channel', from: slot?.name ? slot.name : null, to: channel.name })
	if (info.advertLocationShared) changes.push({ setting: 'publicPosition', from: true, to: false })
	return {
		kind: 'ready',
		changes,
		radio: { ...target.radio },
		scope,
		channel,
		saved: saved ?? {
			radio: info.radio,
			channelIndex: index,
			channel: slot?.name ? slot : null,
			advertLocationShared: info.advertLocationShared,
			defaultScope: currentScope,
		},
	}
}

// Nothing to change: the beacon is ready for the Opération.
export function isBeaconReady(info: BeaconInfo, target: BeaconTarget): boolean {
	const plan = planSetup(info, target)
	return plan.kind === 'ready' && plan.changes.length === 0
}

// Writes only what changes, in the order the screen lists it.
export async function configureBeacon(
	client: CompanionClient,
	info: BeaconInfo,
	plan: Extract<SetupPlan, { kind: 'ready' }>,
): Promise<void> {
	const changed = new Set(plan.changes.map((c) => c.setting))
	if (changed.has('frequency') || changed.has('relay')) await client.setRadio(plan.radio)
	if (changed.has('region')) await client.setDefaultScope(plan.scope)
	if (changed.has('channel')) await client.setChannel(plan.channel)
	if (changed.has('publicPosition')) await client.setAdvertLocation(info.otherParams, false)
}

// SET_CHANNEL with an empty name and a zero key deletes the slot.
function emptySlot(index: number): Channel {
	return { index, name: '', secret: new Uint8Array(CHANNEL_SECRET_BYTES) }
}

// What the slot gets back. A channel of an earlier Opération is not put back.
function channelToRestore(saved: SavedBeaconSettings): Channel {
	return saved.channel && !isFaufilChannel(saved.channel)
		? saved.channel
		: emptySlot(saved.channelIndex)
}

// « Retirer et remettre ses réglages ».
export async function restoreBeacon(
	client: CompanionClient,
	info: BeaconInfo,
	saved: SavedBeaconSettings,
): Promise<void> {
	await client.setRadio(saved.radio)
	if (info.defaultScope !== 'unsupported') await client.setDefaultScope(saved.defaultScope)
	await client.setChannel(channelToRestore(saved))
	if (saved.advertLocationShared !== info.advertLocationShared)
		await client.setAdvertLocation(info.otherParams, saved.advertLocationShared)
}

// The Opération is closed or left: its channel goes, the rest stays until « Retirer ».
export async function removeOperationChannel(
	client: CompanionClient,
	info: BeaconInfo,
): Promise<boolean> {
	const index = info.channels.findIndex(isFaufilChannel)
	if (index === -1) return false
	await client.setChannel(emptySlot(index))
	return true
}

// The battery is an estimate from the voltage: shown, and sent, by steps of 10 %.
export function batteryStep(millivolts: number | null): number | null {
	return millivolts === null ? null : Math.round(estimateBatteryPercent(millivolts) / 10) * 10
}

// « MeshCore 1.19.0 », from the version the beacon gives (« v1.19.0 »).
export function firmwareLabel(version: string): string {
	return `MeshCore ${version.replace(/^v/i, '')}`
}

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

// The channel key comes from the server in base64. Written out: the phone may lack `atob`.
export function decodeChannelKey(base64: string): Uint8Array {
	const clean = base64.replace(/=+$/, '')
	const out: number[] = []
	let bits = 0
	let value = 0
	for (const char of clean) {
		const digit = BASE64.indexOf(char)
		if (digit === -1) throw new RangeError('channel key is not base64')
		value = (value << 6) | digit
		bits += 6
		if (bits >= 8) {
			bits -= 8
			out.push((value >> bits) & 0xff)
		}
	}
	if (out.length !== CHANNEL_SECRET_BYTES)
		throw new RangeError(`channel key must be ${CHANNEL_SECRET_BYTES} bytes`)
	return Uint8Array.from(out)
}

// What the mission context gives the phone, as the beacon needs it.
export function targetFromMission(mission: {
	channelName: string
	channelKey: string
	radio: RadioSettings
	meshcoreRegion: string | null
}): BeaconTarget {
	return {
		channelName: mission.channelName,
		channelSecret: decodeChannelKey(mission.channelKey),
		radio: { ...mission.radio },
		region: mission.meshcoreRegion,
	}
}
