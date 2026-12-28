import { type ZoneGeometry, haversineDistanceMeters } from '@faufil/domain'

import { createLimiter } from './limiter'
import type { IsochroneProvider } from './reachable-area'

// The Zones d'accès kept in memory, shared by every workstation, and
// their own queue toward ORS. Values come from a load measurement.

export interface AreaRequest {
	assetId: string
	orsProfile: string
	// A Moyen that moved less than this keeps its zone.
	sameAreaMeters: number
	lat: number
	lon: number
	positionAt: Date
	minutes: number
	avoid: { polygons: ZoneGeometry[]; key: string }
}

// `abandoned`: nobody asked for it any more before its turn came, so ORS was never called.
export type AreaOutcome =
	| { status: 'ok'; polygon: ZoneGeometry; avoidIgnored: boolean }
	| { status: 'unavailable' }
	| { status: 'abandoned' }

export interface AreaTicket {
	// When the position the zone starts from was taken.
	positionAt: Date
	value: Promise<AreaOutcome>
	settled: () => AreaOutcome | null
}

interface Entry {
	key: string
	lat: number
	lon: number
	createdAt: number
	expiresAt: number
	started: boolean
	settled: AreaOutcome | null
	value: Promise<AreaOutcome>
	// Who asked for it (a Moyen and a duration), and when they last did.
	askers: Map<string, number>
}

interface Choice {
	entry: Entry
	positionAt: Date
}

export interface AreaCacheOptions {
	provider: IsochroneProvider
	now?: () => number
	// Two zones computed at once, apart from the zone théorique's own two.
	maxConcurrent?: number
	ttlMs?: number
	// A Moyen gets a new zone at most this often, however far it moved.
	recomputeEveryMs?: number
	// Waiting work nobody asked for in this long is dropped before it reaches ORS. The app
	// asks again as soon as an answer comes back, and an answer takes 10 s at most.
	abandonMs?: number
	maxEntries?: number
}

export function createAccessAreaCache(options: AreaCacheOptions) {
	const { provider, now = Date.now, maxConcurrent = 2, ttlMs = 10 * 60_000 } = options
	const { recomputeEveryMs = 60_000, abandonMs = 15_000, maxEntries = 500 } = options
	const limit = createLimiter(maxConcurrent)
	const entries = new Set<Entry>() // oldest first
	const current = new Map<string, Choice>() // what each asker got last

	function drop(entry: Entry) {
		entries.delete(entry)
		for (const [asker, choice] of current) if (choice.entry === entry) current.delete(asker)
	}

	function sweep(at: number) {
		for (const entry of entries) if (entry.expiresAt <= at) drop(entry)
		for (const entry of entries) {
			if (entries.size <= maxEntries) break
			if (entry.settled) drop(entry)
		}
	}

	const near = (entry: Entry, request: AreaRequest) =>
		haversineDistanceMeters(entry, request) <= request.sameAreaMeters
	const wanted = (entry: Entry) => [...entry.askers.values()].some((at) => now() - at <= abandonMs)

	async function compute(request: AreaRequest): Promise<AreaOutcome> {
		const { orsProfile, minutes, avoid } = request
		const from = { lat: request.lat, lon: request.lon }
		const query = { orsProfile, minutes, from, avoidPolygons: avoid.polygons }
		const first = await provider.isochrone(query)
		if (first.status === 'ok') return { status: 'ok', polygon: first.polygon, avoidIgnored: false }
		if (!first.cannotBuild || avoid.polygons.length === 0) return { status: 'unavailable' }
		// With zones to avoid, ORS can fail (3099) where it builds the zone without them.
		const second = await provider.isochrone({ ...query, avoidPolygons: [] })
		return second.status === 'ok'
			? { status: 'ok', polygon: second.polygon, avoidIgnored: true }
			: { status: 'unavailable' }
	}

	function create(request: AreaRequest, key: string, asker: string, at: number): Entry {
		const { lat, lon } = request
		const askers = new Map([[asker, at]]) // before `limit`, which can start the task now
		const placeholder = Promise.resolve<AreaOutcome>({ status: 'abandoned' })
		const entry: Entry = {
			key,
			lat,
			lon,
			askers,
			createdAt: at,
			expiresAt: at + ttlMs,
			started: false,
			settled: null,
			value: placeholder,
		}
		entry.value = limit(async (): Promise<AreaOutcome> => {
			if (!wanted(entry)) return { status: 'abandoned' }
			entry.started = true
			return compute(request)
		}).catch((): AreaOutcome => ({ status: 'unavailable' }))
		entry.value.then((outcome) => {
			entry.settled = outcome
			if (outcome.status !== 'ok') drop(entry) // the next request asks ORS again
		})
		entries.add(entry)
		return entry
	}

	// The zone this Moyen had stays when it barely moved, or when it is under a minute old
	// and already computed or in ORS's hands.
	function keeps(mine: Choice, request: AreaRequest, key: string, at: number) {
		const { entry } = mine
		if (entry.key !== key) return false
		if (near(entry, request)) return true
		return at - entry.createdAt < recomputeEveryMs && (entry.started || entry.settled !== null)
	}

	function choose(request: AreaRequest, key: string, asker: string, at: number): Choice {
		const mine = current.get(asker)
		if (mine && keeps(mine, request, key, at)) return mine
		// A zone still waiting for this Moyen is replaced, never stacked.
		mine?.entry.askers.delete(asker)
		const positionAt = request.positionAt
		for (const entry of entries)
			if (entry.key === key && near(entry, request)) return { entry, positionAt }
		return { entry: create(request, key, asker, at), positionAt }
	}

	return {
		request(request: AreaRequest): AreaTicket {
			const at = now()
			sweep(at)
			const asker = `${request.assetId}|${request.minutes}`
			const key = [request.orsProfile, request.minutes, request.avoid.key].join('|')
			const choice = choose(request, key, asker, at)
			choice.entry.askers.set(asker, at)
			current.set(asker, choice)
			const { entry, positionAt } = choice
			return { positionAt, value: entry.value, settled: () => entry.settled }
		},
		clear() {
			entries.clear()
			current.clear()
		},
	}
}

// Waits for every zone, but never longer than `waitMs`: what is not ready answers `pending`.
export async function settleWithin(tickets: AreaTicket[], waitMs: number): Promise<void> {
	let timer: ReturnType<typeof setTimeout> | undefined
	const timeout = new Promise<void>((resolve) => {
		timer = setTimeout(resolve, waitMs)
	})
	await Promise.race([Promise.all(tickets.map((ticket) => ticket.value)), timeout])
	clearTimeout(timer)
}
