// How a Tracker's uploaded diagnostic log reads in the Supervision drill-down.
//
// The decision worth isolating is the *absence*. "This Tracker has never reported
// anything" and "it has reported, but nothing in this window" look identical on screen if
// you only check `rows.length === 0`, and they call for opposite conclusions: the first
// says the client never uploaded (a bug in the app, or a build too old), the second says
// the client is fine and this particular window is simply quiet — move the window.
//
// Pure, so that distinction is pinned by tests rather than by reading the JSX.

export interface TrackerDebugLogUpload {
	id: string
	platform: string
	osVersion: string | null
	appVersion: string
	fromSeq: number
	toSeq: number
	log: string
	createdAt: string | Date
}

export type DebugLogState =
	// No User on the Tracker at all — there is no uploader, so there can be no upload.
	| { kind: 'no-uploader' }
	| { kind: 'loading' }
	// Never reported anything, in any window.
	| { kind: 'never-reported' }
	// Has reported before, just not inside the window on screen.
	| { kind: 'none-in-window' }
	| { kind: 'uploads'; uploads: TrackerDebugLogUpload[] }

export function describeDebugLogState(input: {
	hasUserId: boolean
	isLoading: boolean
	uploads: TrackerDebugLogUpload[] | undefined
	hasAnyEver: boolean | undefined
}): DebugLogState {
	if (!input.hasUserId) return { kind: 'no-uploader' }
	if (input.isLoading || input.uploads === undefined) return { kind: 'loading' }
	if (input.uploads.length > 0) return { kind: 'uploads', uploads: input.uploads }
	return input.hasAnyEver ? { kind: 'none-in-window' } : { kind: 'never-reported' }
}

export function debugLogStateMessageKey(state: DebugLogState): string {
	switch (state.kind) {
		case 'no-uploader':
			return 'instanceAdmin.supervision.debugLog.noUploader'
		case 'loading':
			return 'instanceAdmin.supervision.debugLog.loading'
		case 'never-reported':
			return 'instanceAdmin.supervision.debugLog.neverReported'
		case 'none-in-window':
			return 'instanceAdmin.supervision.debugLog.noneInWindow'
		default:
			return 'instanceAdmin.supervision.debugLog.title'
	}
}

// The upload's own context, which may differ from the device info band: that band
// shows what the phone is running *now*, this shows what it was running when it uploaded.
// A tester who updated in between makes the two disagree, and the difference is itself
// diagnostic — so it is shown per upload rather than assumed to match.
export function describeUploadContext(upload: TrackerDebugLogUpload): string {
	const os = upload.osVersion ? `${upload.platform} ${upload.osVersion}` : upload.platform
	return `${os} · ${upload.appVersion}`
}

// An upload can be long and several accumulate; rendering every line of every
// upload at once is what makes the screen unusable. Only the tail is shown until asked:
// the end of a log is where the last thing that happened is.
export const COLLAPSED_LOG_LINES = 20

export interface LogPreview {
	lines: string[]
	// How many lines are hidden above what is shown — 0 when the whole log is on screen.
	hiddenLineCount: number
}

export function previewLog(log: string, expanded: boolean): LogPreview {
	const lines = log.split('\n')
	if (expanded || lines.length <= COLLAPSED_LOG_LINES) {
		return { lines, hiddenLineCount: 0 }
	}
	return {
		lines: lines.slice(-COLLAPSED_LOG_LINES),
		hiddenLineCount: lines.length - COLLAPSED_LOG_LINES,
	}
}
