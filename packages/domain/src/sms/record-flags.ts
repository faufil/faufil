// The flags of a record (« fiche »), in its two versions.
// Version 1, one byte: bit 0 message, bit 1 SOS, bit 2 position, bits 3-7 accuracy code
// (zero without a position).
// Version 2 adds the Moyen's status. All eight bits of version 1 are taken, so its first
// byte is 0xF8 | message | SOS: accuracy bits without a position, which version 1 never
// writes and refuses. A second byte follows: bit 0 position, bit 1 status, bits 2-6 accuracy
// code, bit 7 zero. A phone writes version 2 only for a record that carries a status, so the
// records of version 1 keep their bytes and are still read.

export interface RecordFlags {
	message: boolean
	sos: boolean
	position: boolean
	status: boolean
	/** Zero without a position. */
	accuracyCode: number
	/** 1 for version 1, 2 for version 2. */
	bytes: number
}

const MESSAGE = 0b001
const SOS = 0b010
const POSITION = 0b100
const V2_MARK = 0b1111_1000
const V2_POSITION = 0b01
const V2_STATUS = 0b10

/** The short id of a status on 2 bytes: an Operation has a few statuses only. */
export const RECORD_STATUS_ID_BYTES = 2

export function encodeRecordFlags(flags: Omit<RecordFlags, 'bytes'>): Uint8Array {
	const common = (flags.message ? MESSAGE : 0) | (flags.sos ? SOS : 0)
	const accuracy = flags.position ? flags.accuracyCode : 0
	if (!flags.status) {
		return Uint8Array.of(common | (flags.position ? POSITION : 0) | (accuracy << 3))
	}
	return Uint8Array.of(
		V2_MARK | common,
		(flags.position ? V2_POSITION : 0) | V2_STATUS | (accuracy << 2),
	)
}

/** Null for bytes that no version writes. */
export function decodeRecordFlags(payload: Uint8Array, offset: number): RecordFlags | null {
	const first = payload[offset]
	if (first === undefined) return null
	const common = { message: (first & MESSAGE) !== 0, sos: (first & SOS) !== 0 }
	if ((first & V2_MARK) !== V2_MARK || (first & POSITION) !== 0) {
		const position = (first & POSITION) !== 0
		if (!position && first >> 3 !== 0) return null
		return { ...common, position, status: false, accuracyCode: first >> 3, bytes: 1 }
	}
	const second = payload[offset + 1]
	if (second === undefined || second & 0x80) return null
	const position = (second & V2_POSITION) !== 0
	const accuracyCode = second >> 2
	if (!position && accuracyCode !== 0) return null
	return { ...common, position, status: (second & V2_STATUS) !== 0, accuracyCode, bytes: 2 }
}
