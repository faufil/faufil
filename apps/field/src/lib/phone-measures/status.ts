// What the Diagnostic screen shows of the Mesures du téléphone. The last send
// time, the rows still on the phone, and the state the newest row describes.
//
// The last send time is kept on the phone (the app restarts at will, and "last sent" must
// survive that). The newest row sent is kept in memory only: right after a send the queue is
// empty, and the screen still has something to show until the next row.
import type { PhoneNetwork } from '@faufil/domain'
import AsyncStorage from '@react-native-async-storage/async-storage'

import { nativePhoneMeasures } from './native'
import { toIngestRow } from './rows'

export const PHONE_MEASURES_LAST_SENT_KEY = 'faufil-field-phone-measures-last-sent'

// The native queue never keeps more (PhoneMeasureQueue.kt, PhoneMeasureQueue.swift).
const QUEUE_MAX_ROWS = 10_000
// The native side writes a row each minute while it measures: older than this, the row no
// longer says what the phone is doing now.
export const CURRENT_ROW_MAX_AGE_MS = 3 * 60_000

export interface PhoneMeasureNow {
	network: PhoneNetwork | null
	// 0 to 4, Android only.
	signal: number | null
	batteryLevel: number | null
	powerSaver: boolean | null
	soloOutingActive: boolean | null
}

export interface PhoneMeasuresStatus {
	lastSentAt: Date | null
	pending: number
	// Null when no row is recent enough.
	now: PhoneMeasureNow | null
}

type Row = Record<string, unknown>

let lastSentRow: Row | null = null

const asNumber = (value: unknown) => (typeof value === 'number' ? value : null)
const asBoolean = (value: unknown) => (typeof value === 'boolean' ? value : null)
const capturedMs = (row: Row) => Date.parse(String(row.capturedAt))

/** upload.ts, once the server answered for these rows. */
export async function notePhoneMeasuresSent(rows: Row[], at: Date): Promise<void> {
	const newest = rows.reduce<Row | null>(
		(best, row) => (best === null || capturedMs(row) > capturedMs(best) ? row : best),
		null,
	)
	if (newest && (lastSentRow === null || capturedMs(newest) >= capturedMs(lastSentRow))) {
		lastSentRow = newest
	}
	try {
		await AsyncStorage.setItem(PHONE_MEASURES_LAST_SENT_KEY, String(at.getTime()))
	} catch {
		// Shown for this run only.
	}
}

async function loadLastSentAt(): Promise<Date | null> {
	try {
		const raw = await AsyncStorage.getItem(PHONE_MEASURES_LAST_SENT_KEY)
		const ms = raw === null ? Number.NaN : Number(raw)
		return Number.isFinite(ms) ? new Date(ms) : null
	} catch {
		return null
	}
}

function toNow(row: Row): PhoneMeasureNow {
	return {
		network: (row.network as PhoneNetwork | null | undefined) ?? null,
		signal: asNumber(row.signal),
		batteryLevel: asNumber(row.batteryLevel),
		powerSaver: asBoolean(row.powerSaver),
		soloOutingActive: asBoolean(row.soloOutingActive),
	}
}

export async function readPhoneMeasuresStatus(nowMs = Date.now()): Promise<PhoneMeasuresStatus> {
	const stored = await nativePhoneMeasures.read(QUEUE_MAX_ROWS)
	const lastStored = stored.length > 0 ? toIngestRow(stored[stored.length - 1].json) : null
	const newest = [lastStored, lastSentRow]
		.filter((row): row is Row => row !== null)
		.sort((a, b) => capturedMs(b) - capturedMs(a))[0]
	const recent = newest !== undefined && nowMs - capturedMs(newest) <= CURRENT_ROW_MAX_AGE_MS
	return {
		lastSentAt: await loadLastSentAt(),
		pending: stored.length,
		now: recent ? toNow(newest) : null,
	}
}

/** Sign-out and local wipe (index.ts): the next person starts from nothing. */
export async function forgetPhoneMeasuresStatus(): Promise<void> {
	lastSentRow = null
	try {
		await AsyncStorage.removeItem(PHONE_MEASURES_LAST_SENT_KEY)
	} catch {
		// The local wipe removes it too.
	}
}
