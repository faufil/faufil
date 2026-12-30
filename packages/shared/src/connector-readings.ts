import {
	and,
	connectors,
	db,
	desc,
	eq,
	inArray,
	isNotNull,
	isNull,
	organizationTrackers,
	trackers,
} from '@faufil/db'
import {
	type ConnectorReading,
	DEFAULT_READING_ACCURACY_METERS,
	type ReadingResult,
	type TranslatedReadings,
} from '@faufil/domain'

import { recordDetectedDevice } from './connector-detected-devices'
import {
	type OperationIngestWindow,
	outsideIngestWindow,
	resolveOperationIngestWindow,
} from './operation-ingest-window'
import { type PositionReading, insertAndPublishPositionReadings } from './position-ingest'
import { createRateLimiter } from './rate-limit'
import { type PauseCache, wasTrackerReadingCapturedDuringPause } from './tracker-node-report'

// What `POST /v1/readings` does with the readings of one Connector, once its type has
// translated the body. The Moyen comes from the device's current link, never from the
// caller, and each reading gets its own result, in the order of the body.

// Proposed values, not measured. Over this, a device's readings are `too_many`.
export const READINGS_PER_DEVICE_PER_MINUTE = 300
const deviceLimiter = createRateLimiter({ windowMs: 60_000, max: READINGS_PER_DEVICE_PER_MINUTE })

type Device = typeof organizationTrackers.$inferSelect
type Binding = typeof trackers.$inferSelect & { assetId: string }
type Entry = { index: number; reading: ConnectorReading }

// For the tests: start each one with empty counters.
export function resetReadingLimits(): void {
	deviceLimiter.reset()
}

async function devicesOf(connectorId: string, deviceIds: string[]): Promise<Map<string, Device>> {
	if (deviceIds.length === 0) return new Map()
	const rows = await db
		.select()
		.from(organizationTrackers)
		.where(
			and(
				eq(organizationTrackers.connectorId, connectorId),
				inArray(organizationTrackers.nodeId, deviceIds),
			),
		)
	return new Map(rows.map((device) => [device.nodeId, device]))
}

// The current link of each device: its binding that is not ended, the newest if several.
async function bindingsOf(devices: Device[]): Promise<Map<string, Binding>> {
	if (devices.length === 0) return new Map()
	const rows = await db
		.select()
		.from(trackers)
		.where(
			and(
				inArray(
					trackers.organizationTrackerId,
					devices.map((device) => device.id),
				),
				isNull(trackers.endedAt),
				isNotNull(trackers.assetId),
			),
		)
		.orderBy(desc(trackers.createdAt))
	const bindings = new Map<string, Binding>()
	for (const row of rows) {
		if (!row.organizationTrackerId || !row.assetId || bindings.has(row.organizationTrackerId))
			continue
		bindings.set(row.organizationTrackerId, { ...row, assetId: row.assetId })
	}
	return bindings
}

function toPositionReading(reading: ConnectorReading): PositionReading {
	return {
		lat: reading.lat,
		lon: reading.lon,
		accuracy: reading.accuracy ?? DEFAULT_READING_ACCURACY_METERS,
		heading: reading.heading,
		speed: reading.speed,
		batteryLevel: reading.batteryLevel,
		capturedAt: reading.capturedAt,
	}
}

// Why a reading from a linked device is not stored, or null when it may be.
// Pause, opening and closure follow the capture time, as for every other source.
type WindowCache = Map<string, Promise<OperationIngestWindow>>
async function refusal(
	binding: Binding | undefined,
	capturedAt: Date,
	windows: WindowCache,
	pauses: PauseCache,
): Promise<ReadingResult | null> {
	// Captured before the link began: it may concern another Moyen.
	if (!binding || capturedAt < binding.createdAt) return 'not_linked'
	const window =
		windows.get(binding.operationId) ?? resolveOperationIngestWindow(binding.operationId)
	windows.set(binding.operationId, window)
	const outside = outsideIngestWindow(await window, capturedAt)
	if (outside) return outside === 'closed' ? 'operation_closed' : 'operation_not_open'
	if (await wasTrackerReadingCapturedDuringPause(binding.assetId, capturedAt, pauses)) {
		return 'paused'
	}
	return null
}

// One insert per link, through the path every position takes.
async function storeLinked(
	binding: Binding,
	entries: Entry[],
	results: ReadingResult[],
): Promise<void> {
	const readings = entries.map((entry) => toPositionReading(entry.reading))
	const inserted = await insertAndPublishPositionReadings({
		operationId: binding.operationId,
		assetId: binding.assetId,
		userId: null,
		trackerId: binding.id,
		topicSegment: `tracker-${binding.id}`,
		readings,
	})
	entries.forEach((entry, i) => {
		results[entry.index] = inserted.has(readings[i]) ? 'stored' : 'duplicate'
	})
}

// Last reading and battery of an enrolled device, linked or not. Never its position.
async function refreshHealth(
	device: Device,
	binding: Binding | undefined,
	entries: Entry[],
	now: Date,
): Promise<void> {
	const battery = entries
		.filter((entry) => entry.reading.batteryLevel !== null)
		.sort((a, b) => b.reading.capturedAt.getTime() - a.reading.capturedAt.getTime())[0]
		?.reading.batteryLevel
	await db
		.update(organizationTrackers)
		.set({ lastSeenAt: now, lastBatteryLevel: battery ?? device.lastBatteryLevel })
		.where(eq(organizationTrackers.id, device.id))
	if (!binding) return
	await db
		.update(trackers)
		.set({ lastSeenAt: now, batteryLevel: battery ?? binding.batteryLevel })
		.where(eq(trackers.id, binding.id))
}

// An unknown device is detected: its identifier, its name and when, never a position.
async function detect(connectorId: string, deviceId: string, entries: Entry[], now: Date) {
	const name =
		[...entries].reverse().find((entry) => entry.reading.deviceName)?.reading.deviceName ?? null
	await recordDetectedDevice({ connectorId, deviceId, name, seenAt: now })
}

function groupByDevice(entries: Entry[]): Map<string, Entry[]> {
	const groups = new Map<string, Entry[]>()
	for (const entry of entries) {
		const group = groups.get(entry.reading.deviceId) ?? []
		group.push(entry)
		groups.set(entry.reading.deviceId, group)
	}
	return groups
}

// The readings of one enrolled device: each refused one gets its reason, the rest are stored.
async function ingestDevice(
	device: Device,
	binding: Binding | undefined,
	entries: Entry[],
	results: ReadingResult[],
	caches: { windows: WindowCache; pauses: PauseCache },
	now: Date,
): Promise<void> {
	const accepted: Entry[] = []
	for (const entry of entries) {
		const reason = await refusal(binding, entry.reading.capturedAt, caches.windows, caches.pauses)
		if (reason) results[entry.index] = reason
		else accepted.push(entry)
	}
	if (binding && accepted.length > 0) await storeLinked(binding, accepted, results)
	await refreshHealth(device, binding, entries, now)
}

export async function ingestConnectorReadings(
	connectorId: string,
	readings: TranslatedReadings,
	now = new Date(),
): Promise<ReadingResult[]> {
	const results: ReadingResult[] = readings.map(() => 'invalid')
	const entries: Entry[] = []
	readings.forEach((reading, index) => {
		if (!reading) return
		if (deviceLimiter(`${connectorId}:${reading.deviceId}`)) entries.push({ index, reading })
		else results[index] = 'too_many'
	})
	if (entries.length === 0) return results

	const groups = groupByDevice(entries)
	const devices = await devicesOf(connectorId, [...groups.keys()])
	const bindings = await bindingsOf([...devices.values()])
	const caches = { windows: new Map() as WindowCache, pauses: new Map() }
	for (const [deviceId, group] of groups) {
		const device = devices.get(deviceId)
		if (device) {
			await ingestDevice(device, bindings.get(device.id), group, results, caches, now)
			continue
		}
		await detect(connectorId, deviceId, group, now)
		for (const entry of group) results[entry.index] = 'unknown_device'
	}
	await db.update(connectors).set({ lastReadingAt: now }).where(eq(connectors.id, connectorId))
	return results
}
