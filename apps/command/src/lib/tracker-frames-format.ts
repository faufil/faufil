// Pure formatting/threshold helpers for the Tracker frames drill-down
// (tracker-frames-drilldown.tsx), split out so the field-debugging rules — "hide the
// date when it's today", the latency/accuracy colour thresholds, and the copy-to-
// clipboard text — are unit-testable without rendering the panel.

export function isSameDay(a: Date, b: Date): boolean {
	return (
		a.getFullYear() === b.getFullYear() &&
		a.getMonth() === b.getMonth() &&
		a.getDate() === b.getDate()
	)
}

// A frame's timestamp: the time alone when it falls on the current day (the common case
// in a live supervision window), the full date+time otherwise — so a window that spans
// midnight stays unambiguous. Locale is the app's language, timezone the runtime's.
export function formatFrameTimestamp(
	value: string | Date,
	language: string,
	now: Date = new Date(),
): string {
	const date = new Date(value)
	return isSameDay(date, now) ? date.toLocaleTimeString(language) : date.toLocaleString(language)
}

// The three-level scale the coloured columns use — kept as a semantic level, not a CSS
// class, so this stays presentation-free and testable; the component maps it to a colour.
export type SupervisionLevel = 'normal' | 'warning' | 'critical'

// Latency of the "Reçu" column: orange past 30s, red past 2 min.
export function latencyLevel(lagSeconds: number): SupervisionLevel {
	if (lagSeconds > 120) return 'critical'
	if (lagSeconds > 30) return 'warning'
	return 'normal'
}

// GPS accuracy: orange past 10 m, red past 20 m. Larger = worse.
export function accuracyLevel(accuracy: number): SupervisionLevel {
	if (accuracy > 20) return 'critical'
	if (accuracy > 10) return 'warning'
	return 'normal'
}

export interface CopyableFrame {
	capturedAt: string | Date
	receivedAt: string | Date
	lagSeconds: number
	lat: number
	lon: number
	accuracy: number
	heading: number | null
	speed: number | null
	batteryLevel: number | null
}

const COPY_NONE = '—'

// Tab-separated, one line per frame plus a header — the loaded rows exactly as shown
// (the caller passes the paginated `rows`), pasteable into a chat or a sheet. Full
// timestamps here (not the today-collapsed form) so a pasted extract never loses its day.
export function framesToCopyText(frames: CopyableFrame[], language: string): string {
	const header = [
		'capturé',
		'reçu',
		'latence',
		'position',
		'précision',
		'cap',
		'vitesse',
		'batterie',
	].join('\t')
	const lines = frames.map((f) =>
		[
			new Date(f.capturedAt).toLocaleString(language),
			new Date(f.receivedAt).toLocaleString(language),
			`${f.lagSeconds}s`,
			`${f.lat.toFixed(5)}, ${f.lon.toFixed(5)}`,
			`${Math.round(f.accuracy)} m`,
			f.heading != null ? `${Math.round(f.heading)}°` : COPY_NONE,
			f.speed != null ? `${f.speed.toFixed(1)} m/s` : COPY_NONE,
			f.batteryLevel != null ? `${f.batteryLevel}%` : COPY_NONE,
		].join('\t'),
	)
	return [header, ...lines].join('\n')
}

export interface CopyableUpload {
	createdAt: string | Date
	fromSeq: number
	toSeq: number
	log: string
}

// One block per visible upload — a timestamped, sequence-tagged header line then the log
// body — separated by blank lines. Mirrors what the panel shows (the caller passes only
// the currently-visible uploads).
export function uploadsToCopyText(uploads: CopyableUpload[], language: string): string {
	return uploads
		.map(
			(u) =>
				`[${new Date(u.createdAt).toLocaleString(language)}] seq ${u.fromSeq}–${u.toSeq}\n${u.log}`,
		)
		.join('\n\n')
}
