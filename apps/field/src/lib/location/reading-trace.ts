// One diagnostic log line per location reading while a Sortie en solo runs on this
// phone, so a trace that goes back and forth can be read after the walk: which SDK
// event produced each reading, how old it was, whether it carried a speed and a heading.
//
// Never a coordinate: the diagnostic log is exported and uploaded. The only thing kept
// from the coordinates is the distance to the previous reading, in memory.
import type { Location } from 'react-native-background-geolocation'

import { haversineDistanceMeters, sdkSensorValueOrNull } from '@faufil/domain'

import { logDiagnosticEvent } from '../diagnostic-log'

// The SDK callback that delivered the reading.
export type ReadingSource = 'location' | 'heartbeat'

export interface PreviousReading {
	lat: number
	lon: number
	capturedAtMs: number
}

let previous: PreviousReading | null = null

function toMs(value: string | number | undefined): number {
	return value === undefined ? Number.NaN : new Date(value).getTime()
}

function timeOfDay(ms: number): string {
	return Number.isFinite(ms) ? `${new Date(ms).toISOString().slice(11, 19)}Z` : '?'
}

function presence(value: number | undefined): string {
	return sdkSensorValueOrNull(value) === null ? 'non' : 'oui'
}

function describeOrigin(location: Location, source: ReadingSource): string {
	const flags = [location.sample ? 'échantillon' : null, location.mock ? 'simulé' : null]
		.filter((flag) => flag !== null)
		.join(', ')
	const event = location.event ? `/${location.event}` : ''
	return `Relevé ${source}${event}${flags ? ` (${flags})` : ''}`
}

function describeGap(location: Location, capturedAtMs: number, prev: PreviousReading | null) {
	if (!prev) return 'pas de relevé précédent'
	const meters = Math.round(
		haversineDistanceMeters(prev, {
			lat: location.coords.latitude,
			lon: location.coords.longitude,
		}),
	)
	const seconds = Number.isFinite(capturedAtMs - prev.capturedAtMs)
		? `${Math.round((capturedAtMs - prev.capturedAtMs) / 1000)} s`
		: '? s'
	return `${meters} m et ${seconds} après le précédent`
}

export function describeSoloReading(
	location: Location,
	source: ReadingSource,
	receivedAtMs: number,
	prev: PreviousReading | null,
): string {
	const capturedAtMs = toMs(location.timestamp)
	const age = typeof location.age === 'number' ? `${Math.round(location.age)} ms` : '?'
	const accuracy = Number.isFinite(location.coords.accuracy)
		? `${Math.round(location.coords.accuracy)} m`
		: '?'
	return [
		describeOrigin(location, source),
		`pris ${timeOfDay(capturedAtMs)}`,
		`enregistré ${timeOfDay(toMs(location.recorded_at))}`,
		`reçu ${timeOfDay(receivedAtMs)}`,
		`âge ${age}`,
		`vitesse ${presence(location.coords.speed)}`,
		`cap ${presence(location.coords.heading)}`,
		`précision ${accuracy}`,
		describeGap(location, capturedAtMs, prev),
		location.is_moving ? 'en mouvement' : 'arrêt',
		`activité ${location.activity?.type ?? '?'}`,
		`id ${location.uuid?.slice(0, 8) ?? '?'}`,
	].join(', ')
}

// The caller decides that a Sortie runs: the provider from its runtime state, the
// headless task from the stored Sortie.
export function logSoloReading(location: Location, source: ReadingSource): void {
	logDiagnosticEvent('info', describeSoloReading(location, source, Date.now(), previous))
	previous = {
		lat: location.coords.latitude,
		lon: location.coords.longitude,
		capturedAtMs: toMs(location.timestamp),
	}
}

// At the end of a Sortie: the next one starts without a distance to a stale reading.
export function resetSoloReadingTrace(): void {
	previous = null
}
