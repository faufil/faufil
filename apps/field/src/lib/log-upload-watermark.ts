import AsyncStorage from '@react-native-async-storage/async-storage'

// How much of the log has already gone up, and when.
//
// **Persisted, not in memory.** The OS kills and relaunches this JS process at will, and
// a counter in memory would not survive the very thing it is meant to measure: the app
// coming back after a long absence is exactly the case where the rate limit matters, and
// exactly the case where the process is freshest. An in-memory limit would let every cold
// return upload, which on a phone the OS churns is no limit at all.
//
// Same "load once per process lifetime behind a flag" shape as poi-outbox-store.ts
// and diagnostic-log.ts.

const STORAGE_KEY = 'faufil.diagnosticLog.uploadWatermark'

export interface UploadWatermark {
	// The highest log sequence already uploaded successfully. 0 when nothing ever has.
	lastUploadedSeq: number
	// Epoch ms of the last success, or null. Shown on the profile screen so a tester can
	// see the thing is working — without it, a missing upload is undebuggable remotely,
	// which is the very problem this ticket exists to fix.
	lastUploadAt: number | null
}

const EMPTY: UploadWatermark = { lastUploadedSeq: 0, lastUploadAt: null }

let watermark: UploadWatermark = EMPTY
let loaded = false
let persistChain: Promise<void> = Promise.resolve()

export function flushUploadWatermarkPersistence(): Promise<void> {
	return persistChain
}

export async function loadUploadWatermark(): Promise<UploadWatermark> {
	if (loaded) return watermark
	loaded = true
	try {
		const raw = await AsyncStorage.getItem(STORAGE_KEY)
		const parsed = raw ? (JSON.parse(raw) as Partial<UploadWatermark>) : null
		watermark = {
			lastUploadedSeq: typeof parsed?.lastUploadedSeq === 'number' ? parsed.lastUploadedSeq : 0,
			lastUploadAt: typeof parsed?.lastUploadAt === 'number' ? parsed.lastUploadAt : null,
		}
	} catch (error) {
		// A corrupt payload degrades to "never uploaded" rather than throwing: the worst
		// outcome is one redundant upload, and this must never be able to break a launch.
		console.warn('[diagnostic-log] could not read the upload watermark', error)
		watermark = EMPTY
	}
	return watermark
}

export function readUploadWatermark(): UploadWatermark {
	return watermark
}

export async function writeUploadWatermark(next: UploadWatermark): Promise<UploadWatermark> {
	watermark = next
	persistChain = persistChain
		.then(() => AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)))
		.catch((error) => {
			console.warn('[diagnostic-log] could not persist the upload watermark', error)
		})
	await persistChain
	return watermark
}

// Tests only.
export function __resetUploadWatermarkForTests(): void {
	watermark = EMPTY
	loaded = false
	persistChain = Promise.resolve()
}
