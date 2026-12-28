// The CSV of a replayed Suivi, built in the browser: each point, and the
// phone's measures when it was taken.
import { csvRow } from '@faufil/domain'

import type { ReplayViewPoint } from './phone-replay-view'

/** Times in ISO 8601, UTC. */
export function replayCsv(points: readonly ReplayViewPoint[], headers: readonly string[]): string {
	const rows = points.map((point) =>
		csvRow([
			new Date(point.capturedAt),
			new Date(point.receivedAt),
			Math.round(point.lagSeconds * 10) / 10,
			point.lat,
			point.lon,
			point.accuracy,
			point.speed,
			point.heading,
			point.batteryLevel,
			point.phone?.network ?? null,
			point.phone?.signal ?? null,
			point.phone?.charging == null ? null : String(point.phone.charging),
			point.phone?.app ?? null,
		]),
	)
	return [csvRow([...headers]), ...rows].join('')
}

export const REPLAY_CSV_COLUMNS = [
	'captured',
	'received',
	'lag',
	'lat',
	'lon',
	'accuracy',
	'speed',
	'heading',
	'battery',
	'network',
	'signal',
	'charging',
	'app',
] as const
