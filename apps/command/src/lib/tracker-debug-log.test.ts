import { describe, expect, it } from 'vitest'

import {
	COLLAPSED_LOG_LINES,
	type TrackerDebugLogUpload,
	debugLogStateMessageKey,
	describeDebugLogState,
	describeUploadContext,
	previewLog,
} from './tracker-debug-log'

const upload = (overrides: Partial<TrackerDebugLogUpload> = {}): TrackerDebugLogUpload => ({
	id: 'upload-1',
	platform: 'android',
	osVersion: '14',
	appVersion: '1.4.0 (28)',
	fromSeq: 1,
	toSeq: 120,
	log: 'ligne',
	createdAt: '2026-08-10T12:00:00.000Z',
	...overrides,
})

// "never reported" and "reported, but nothing in this window" look identical if you
// only check whether the list is empty, and they call for opposite conclusions: the first
// says the client never uploaded, the second says it did and this window is simply quiet.
describe('describeDebugLogState', () => {
	it('tells "never reported" from "nothing in this window"', () => {
		expect(
			describeDebugLogState({
				hasUserId: true,
				isLoading: false,
				uploads: [],
				hasAnyEver: false,
			}),
		).toEqual({ kind: 'never-reported' })

		expect(
			describeDebugLogState({
				hasUserId: true,
				isLoading: false,
				uploads: [],
				hasAnyEver: true,
			}),
		).toEqual({ kind: 'none-in-window' })
	})

	it('returns the uploads when there are some', () => {
		const uploads = [upload()]

		expect(
			describeDebugLogState({ hasUserId: true, isLoading: false, uploads, hasAnyEver: true }),
		).toEqual({ kind: 'uploads', uploads })
	})

	// A user-less Tracker has no uploader, so "never reported" would
	// be misleading — there is nobody who could have.
	it('says there is no uploader rather than "never reported" for a user-less Tracker', () => {
		expect(
			describeDebugLogState({
				hasUserId: false,
				isLoading: false,
				uploads: [],
				hasAnyEver: false,
			}),
		).toEqual({ kind: 'no-uploader' })
	})

	// An empty list mid-flight must not be reported as an absence — that is the wrong
	// conclusion drawn from a query that simply has not answered yet.
	it('does not mistake a pending query for an absence', () => {
		expect(
			describeDebugLogState({
				hasUserId: true,
				isLoading: true,
				uploads: [],
				hasAnyEver: false,
			}),
		).toEqual({ kind: 'loading' })
		expect(
			describeDebugLogState({
				hasUserId: true,
				isLoading: false,
				uploads: undefined,
				hasAnyEver: undefined,
			}),
		).toEqual({ kind: 'loading' })
	})

	it('gives each absence its own message', () => {
		const keys = [
			debugLogStateMessageKey({ kind: 'no-uploader' }),
			debugLogStateMessageKey({ kind: 'never-reported' }),
			debugLogStateMessageKey({ kind: 'none-in-window' }),
		]

		expect(new Set(keys).size).toBe(3)
	})
})

// The device band shows what the phone runs *now*; this shows what it ran when it
// uploaded. A tester who updated in between makes the two disagree — and that difference
// is itself diagnostic.
describe('describeUploadContext', () => {
	it('names the system, its version and the app version of the upload itself', () => {
		expect(describeUploadContext(upload())).toBe('android 14 · 1.4.0 (28)')
	})

	it('omits an unknown OS version rather than printing a blank', () => {
		expect(describeUploadContext(upload({ osVersion: null }))).toBe('android · 1.4.0 (28)')
	})
})

// An upload can be long and several accumulate; rendering everything at once is what makes
// the screen unusable (an explicit AC).
describe('previewLog', () => {
	const long = Array.from({ length: 60 }, (_, index) => `ligne ${index}`).join('\n')

	it('shows only the tail of a long log, and says how much is hidden', () => {
		const preview = previewLog(long, false)

		expect(preview.lines).toHaveLength(COLLAPSED_LOG_LINES)
		expect(preview.hiddenLineCount).toBe(60 - COLLAPSED_LOG_LINES)
		// The *end* of a log is where the last thing that happened is.
		expect(preview.lines.at(-1)).toBe('ligne 59')
	})

	it('shows everything once expanded', () => {
		const preview = previewLog(long, true)

		expect(preview.lines).toHaveLength(60)
		expect(preview.hiddenLineCount).toBe(0)
	})

	it('does not truncate a short log, nor claim anything is hidden', () => {
		const preview = previewLog('a\nb\nc', false)

		expect(preview.lines).toEqual(['a', 'b', 'c'])
		expect(preview.hiddenLineCount).toBe(0)
	})
})
