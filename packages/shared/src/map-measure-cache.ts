import { haversineDistanceMeters } from '@faufil/domain'

// What the measuring tools keep in memory, shared by every workstation.

// Two requests whose points are all within this distance of each other ask the same thing.
export const SAME_PLACE_METERS = 25

interface Place {
	lat: number
	lon: number
}

interface Entry<T> {
	places: Place[]
	expiresAt: number
	value: Promise<T>
}

// An answer is reused for `ttlMs` while every point stays within 25 m. A pending answer is
// shared too, so two identical requests at the same time make one call. An answer that
// `keep` refuses (a failure) is forgotten once it settles.
export function createProximityCache<T>(now: () => number = Date.now) {
	const entries = new Map<string, Entry<T>>()

	function sweep(at: number) {
		for (const [key, entry] of entries) if (entry.expiresAt <= at) entries.delete(key)
	}

	function samePlaces(a: Place[], b: Place[]) {
		return (
			a.length === b.length &&
			a.every((place, index) => {
				const other = b[index]
				return other !== undefined && haversineDistanceMeters(place, other) <= SAME_PLACE_METERS
			})
		)
	}

	return {
		get(
			key: string,
			places: Place[],
			ttlMs: number,
			compute: () => Promise<T>,
			keep: (value: T) => boolean,
		): Promise<T> {
			const at = now()
			sweep(at)
			const cached = entries.get(key)
			if (cached && samePlaces(cached.places, places)) return cached.value
			const value = compute()
			const entry = { places, expiresAt: at + ttlMs, value }
			entries.set(key, entry)
			const forget = () => {
				if (entries.get(key) === entry) entries.delete(key)
			}
			value.then((settled) => {
				if (!keep(settled)) forget()
			}, forget)
			return value
		},
		clear: () => entries.clear(),
	}
}

export const SUPERSEDED = Symbol('superseded')

// One computation at a time per Operation (the matrix blocks of one Operation never
// leave together). Each person keeps at most one request waiting: a newer one takes its place,
// and the older resolves to `SUPERSEDED` without running.
export function createLatestQueue() {
	const tails = new Map<string, Promise<unknown>>()
	const waiting = new Map<string, symbol>()

	return function run<T>(
		operationId: string,
		personId: string,
		task: () => Promise<T>,
	): Promise<T | typeof SUPERSEDED> {
		const slot = `${operationId}:${personId}`
		const token = Symbol(slot)
		const start = async (): Promise<T | typeof SUPERSEDED> => {
			if (waiting.get(slot) !== token) return SUPERSEDED
			waiting.delete(slot)
			return task()
		}
		waiting.set(slot, token)
		const previous = tails.get(operationId)
		// Nothing running for this Operation: it starts now, before any newer request.
		const mine = previous ? previous.then(start) : start()
		const tail = mine.catch(() => undefined)
		tails.set(operationId, tail)
		tail.then(() => {
			if (tails.get(operationId) === tail) tails.delete(operationId)
		})
		return mine
	}
}
