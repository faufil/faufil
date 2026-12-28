// The Répartition's order engine. Pure: travel matrices in, ordered Tournées
// and unassigned POIs out, no I/O: the seam where a solver such as VROOM could be plugged in
// later (docs/research/routage-moteur-ordre.md §5) without touching the procedures that call it.
// Heuristic: pinned POIs seed their Moyen's Tournée; the free POIs are then inserted one at a
// time by regret-2 (the POI that would lose most by not getting its best Moyen goes first)
// at the cheapest position; every Tournée is finally improved by 2-opt and relocation.
// Product choice, easy to change: an insertion costs the added travel time plus half the Moyen's
// resulting total, so a close but busy Moyen doesn't swallow everything.

// An edge with no known travel time (ORS `null` cell, location absent from the matrix).
// Big enough never to be chosen when an alternative exists, never added to a total.
export const UNREACHABLE = 1e9

// Weight of the Moyen's resulting total in an insertion cost.
const BALANCE_WEIGHT = 0.5
const MAX_IMPROVEMENT_PASSES = 50

export interface TravelMatrix {
	// Location key → row/column.
	index: ReadonlyMap<string, number>
	durations: readonly (readonly (number | null)[])[]
	distances: readonly (readonly (number | null)[])[]
}

export interface OrderVehicle {
	id: string
	// Key into `OrderInput.matrices`: one matrix per travel profile.
	profile: string
	// Where the Moyen is now.
	startKey: string
	// What comes before the free part, in order: the active Dépêche's POI. Never reordered.
	frozenKeys: string[]
	// POIs that stay with this Moyen (épinglés), in their current order. Their rank may move.
	pinnedKeys: string[]
}

export interface OrderInput {
	vehicles: OrderVehicle[]
	// POIs to distribute among the vehicles.
	freeKeys: string[]
	matrices: Record<string, TravelMatrix>
	keepOrder?: boolean // Summarize `pinnedKeys` in the given order, never improve it
}

export interface OrderedTour {
	vehicleId: string
	// Stops after the frozen head, in visiting order (pinned and distributed alike).
	stopKeys: string[]
	// Seconds from now to each stop; null once a leg has no known travel time.
	etaSeconds: (number | null)[]
	totalDurationSeconds: number
	totalDistanceMeters: number
}

export interface OrderResult {
	tours: OrderedTour[]
	unassigned: { key: string; reason: 'unreachable' | 'no_vehicle' }[]
}

type Edge = (from: string, to: string) => number

function edgeOf(
	matrix: TravelMatrix | undefined,
	field: 'durations' | 'distances',
): (from: string, to: string) => number | null {
	return (from, to) => {
		if (!matrix) return null
		const row = matrix.index.get(from)
		const column = matrix.index.get(to)
		if (row === undefined || column === undefined) return null
		return matrix[field][row]?.[column] ?? null
	}
}

interface Working {
	vehicle: OrderVehicle
	edge: Edge
	anchor: string
	stops: string[]
}

function pathCost(work: Working, stops: readonly string[]): number {
	let total = 0
	let previous = work.anchor
	for (const key of stops) {
		total += work.edge(previous, key)
		previous = key
	}
	return total
}

// Cheapest position to insert `key`, with the weighted objective; null when every position
// goes through an unreachable edge.
function bestInsertion(work: Working, key: string): { cost: number; position: number } | null {
	const total = pathCost(work, work.stops)
	let best: { cost: number; position: number } | null = null
	for (let position = 0; position <= work.stops.length; position++) {
		const previous = position === 0 ? work.anchor : (work.stops[position - 1] as string)
		const next = work.stops[position]
		// Each new edge must be known on its own: a sum would hide an unreachable edge
		// behind an unreachable one it replaces.
		const inbound = work.edge(previous, key)
		const outbound = next === undefined ? 0 : work.edge(key, next)
		if (inbound >= UNREACHABLE / 2 || outbound >= UNREACHABLE / 2) continue
		const added = inbound + outbound - (next === undefined ? 0 : work.edge(previous, next))
		const cost = added + BALANCE_WEIGHT * (total + added)
		if (!best || cost < best.cost) best = { cost, position }
	}
	return best
}

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing, 2-opt and relocation read as one loop
function improve(work: Working): void {
	let passes = 0
	let improved = true
	while (improved && passes < MAX_IMPROVEMENT_PASSES) {
		improved = false
		passes++
		let current = pathCost(work, work.stops)
		// 2-opt: reverse a segment.
		for (let i = 0; i < work.stops.length - 1; i++) {
			for (let j = i + 1; j < work.stops.length; j++) {
				const candidate = [
					...work.stops.slice(0, i),
					...work.stops.slice(i, j + 1).reverse(),
					...work.stops.slice(j + 1),
				]
				const cost = pathCost(work, candidate)
				if (cost < current - 1e-9) {
					work.stops = candidate
					current = cost
					improved = true
				}
			}
		}
		// Relocation: move one stop elsewhere in the same Tournée.
		for (let from = 0; from < work.stops.length; from++) {
			for (let to = 0; to < work.stops.length; to++) {
				if (from === to) continue
				const candidate = [...work.stops]
				const [moved] = candidate.splice(from, 1)
				candidate.splice(to, 0, moved as string)
				const cost = pathCost(work, candidate)
				if (cost < current - 1e-9) {
					work.stops = candidate
					current = cost
					improved = true
				}
			}
		}
	}
}

function summarize(
	work: Working,
	distanceOf: (from: string, to: string) => number | null,
): OrderedTour {
	let elapsed: number | null = 0
	let duration = 0
	let distance = 0
	let previous = work.vehicle.startKey
	const etaSeconds: (number | null)[] = []
	// The frozen head is part of the trip (position → head POI → stops), not of the stops.
	const frozen = work.vehicle.frozenKeys.length
	for (const [index, key] of [...work.vehicle.frozenKeys, ...work.stops].entries()) {
		const leg = work.edge(previous, key)
		const known = leg < UNREACHABLE / 2
		if (known) duration += leg
		elapsed = elapsed !== null && known ? elapsed + leg : null
		if (index >= frozen) etaSeconds.push(elapsed)
		distance += distanceOf(previous, key) ?? 0
		previous = key
	}
	return {
		vehicleId: work.vehicle.id,
		stopKeys: work.stops,
		etaSeconds,
		totalDurationSeconds: duration,
		totalDistanceMeters: distance,
	}
}

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing, the regret-2 insertion loop reads as one sequence
export function orderTours(input: OrderInput): OrderResult {
	const works: Working[] = input.vehicles.map((vehicle) => {
		const matrix = input.matrices[vehicle.profile]
		const duration = edgeOf(matrix, 'durations')
		const anchor = vehicle.frozenKeys.at(-1) ?? vehicle.startKey
		return {
			vehicle,
			anchor,
			stops: [...vehicle.pinnedKeys],
			edge: (from, to) => duration(from, to) ?? UNREACHABLE,
		}
	})
	if (!input.keepOrder) for (const work of works) improve(work)
	const unassigned: OrderResult['unassigned'] = []
	const pending = new Set(input.freeKeys)
	if (works.length === 0) {
		for (const key of [...pending].sort()) unassigned.push({ key, reason: 'no_vehicle' })
		return { tours: [], unassigned }
	}

	while (pending.size > 0) {
		let chosen: {
			key: string
			work: Working
			position: number
			cost: number
			regret: number
		} | null = null
		for (const key of [...pending].sort()) {
			const options = works
				.map((work) => ({ work, option: bestInsertion(work, key) }))
				.filter(
					(entry): entry is { work: Working; option: { cost: number; position: number } } =>
						entry.option !== null,
				)
				.sort((a, b) => a.option.cost - b.option.cost)
			const first = options[0]
			if (!first) {
				pending.delete(key)
				unassigned.push({ key, reason: 'unreachable' })
				continue
			}
			const second = options[1]
			const regret = second ? second.option.cost - first.option.cost : UNREACHABLE
			if (
				!chosen ||
				regret > chosen.regret ||
				(regret === chosen.regret && first.option.cost < chosen.cost)
			) {
				chosen = {
					key,
					work: first.work,
					position: first.option.position,
					cost: first.option.cost,
					regret,
				}
			}
		}
		if (!chosen) break
		chosen.work.stops.splice(chosen.position, 0, chosen.key)
		pending.delete(chosen.key)
	}

	if (!input.keepOrder) for (const work of works) improve(work)
	return {
		tours: works.map((work) =>
			summarize(work, edgeOf(input.matrices[work.vehicle.profile], 'distances')),
		),
		unassigned,
	}
}
