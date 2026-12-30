// How long a packet keeps the radio on the air, and the 10 % a beacon may use over an hour.
import { NETWORKS, type NetworkKind } from './radio'

export interface LoraModulation {
	bandwidthHz: number
	spreadingFactor: number
	// MeshCore's value, 5 to 8 for 4/5 to 4/8.
	codingRate: number
	preambleSymbols: number
}

// MeshCore sends 16 preamble symbols (RadioLib begin() in its board files).
export const MESHCORE_PREAMBLE_SYMBOLS = 16

// MeshCore's bytes around the channel data: header, path length, channel hash and MAC, then the
// data with its timestamp and type, padded to 16-byte AES blocks. An estimate on the safe side,
// from BaseChatMesh.cpp and Packet.h; each relay adds a byte to the path.
export function channelPacketBytes(dataLength: number): number {
	const header = 1 + 1 + 1 + 2
	const plain = 4 + 2 + dataLength
	return header + Math.ceil(plain / 16) * 16
}

// Time on air in milliseconds, from Semtech's formula (SX1276 datasheet §4.1.1.7, and AN1200.13
// « LoRa Modem Designer's Guide »): explicit header, CRC on, low data rate optimisation when a
// symbol lasts longer than 16 ms.
export function airtimeMs(payloadBytes: number, modulation: LoraModulation): number {
	const { bandwidthHz, spreadingFactor: sf, codingRate, preambleSymbols } = modulation
	const symbolMs = (2 ** sf / bandwidthHz) * 1000
	const lowDataRate = symbolMs > 16 ? 1 : 0
	const crc = 1
	const implicitHeader = 0
	const numerator = 8 * payloadBytes - 4 * sf + 28 + 16 * crc - 20 * implicitHeader
	const blocks = Math.ceil(numerator / (4 * (sf - 2 * lowDataRate)))
	const payloadSymbols = 8 + Math.max(blocks * codingRate, 0)
	return (preambleSymbols + 4.25) * symbolMs + payloadSymbols * symbolMs
}

export function networkModulation(network: NetworkKind): LoraModulation {
	const { bandwidthHz, spreadingFactor, codingRate } = NETWORKS[network].radio
	return { bandwidthHz, spreadingFactor, codingRate, preambleSymbols: MESHCORE_PREAMBLE_SYMBOLS }
}

// Airtime of channel data of this length on an Opération's network, as our beacon sends it.
export function channelDataAirtimeMs(dataLength: number, network: NetworkKind): number {
	return airtimeMs(channelPacketBytes(dataLength), networkModulation(network))
}

// 869.4 to 869.65 MHz: 10 % of the time (ERC/REC 70-03), counted here over a sliding hour.
export const DUTY_CYCLE_WINDOW_MS = 60 * 60 * 1000
export const DUTY_CYCLE_LIMIT_MS = DUTY_CYCLE_WINDOW_MS / 10

export interface AirtimeUse {
	at: number
	ms: number
}

export function inAirtimeWindow(use: AirtimeUse, now: number): boolean {
	return now - use.at < DUTY_CYCLE_WINDOW_MS
}

export function airtimeUsedMs(uses: readonly AirtimeUse[], now: number): number {
	return uses.reduce((sum, use) => (inAirtimeWindow(use, now) ? sum + use.ms : sum), 0)
}

// Earliest time at which `ms` more fits under `limitMs`, `now` when it already fits.
export function airtimeFreeAt(
	uses: readonly AirtimeUse[],
	now: number,
	ms: number,
	limitMs = DUTY_CYCLE_LIMIT_MS,
): number {
	let used = airtimeUsedMs(uses, now)
	if (used + ms <= limitMs) return now
	const live = uses.filter((u) => inAirtimeWindow(u, now)).sort((a, b) => a.at - b.at)
	for (const use of live) {
		used -= use.ms
		if (used + ms <= limitMs) return use.at + DUTY_CYCLE_WINDOW_MS
	}
	return now + DUTY_CYCLE_WINDOW_MS
}
