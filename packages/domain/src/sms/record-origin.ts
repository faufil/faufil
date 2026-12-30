// The Origine of a piece of data: how a position, a status, a message or
// an Alerte reached the server. Sent by the phone itself over internet, or carried in a
// record (« fiche ») that a teammate's phone received by SMS or from its beacon, then deposited.
import { z } from 'zod'

/** The most relays a MeshCore packet goes through: its path holds 64 hashes. */
export const RECORD_MAX_HOPS = 64

/** How the deposited records reached the phone that deposits them. */
export const recordChannelSchema = z.discriminatedUnion('kind', [
	z.object({ kind: z.literal('sms') }),
	z.object({
		kind: z.literal('beacon'),
		/** The Connecteur type of the beacon (`meshcore`). */
		connectorType: z.string().min(1).max(40),
		/** Relays between the author's beacon and the depositor's: 0 when heard directly. */
		hops: z.number().int().min(0).max(RECORD_MAX_HOPS),
	}),
])
export type RecordChannel = z.infer<typeof recordChannelSchema>

export const DATA_ORIGIN_CHANNELS = ['internet', 'sms', 'beacon'] as const
export type DataOriginChannel = (typeof DATA_ORIGIN_CHANNELS)[number]

export const dataOriginSchema = z.object({
	channel: z.enum(DATA_ORIGIN_CHANNELS),
	/** Beacon only. */
	connectorType: z.string().nullable(),
	/** Beacon only: the relays MeshCore counted. It gives their number, not their names. */
	hops: z.number().int().nullable(),
	/** Whose phone deposited the record (« via »). Null over internet, or for a deleted account. */
	viaUserId: z.string().nullable(),
	viaName: z.string().nullable(),
})
export type DataOrigin = z.infer<typeof dataOriginSchema>

export const INTERNET_ORIGIN: DataOrigin = {
	channel: 'internet',
	connectorType: null,
	hops: null,
	viaUserId: null,
	viaName: null,
}
