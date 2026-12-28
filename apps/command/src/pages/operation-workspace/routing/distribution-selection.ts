// §4 — what the two steps of « Nouveau routage » show, as pure
// functions: the rows and filters of step 1, the proposal of step 2.
// The Moyens of step 1 live in `moyen-rows.ts`.
import type { DistributionExcludedReason, DistributionUnassignedReason } from '@faufil/domain'

import type { MoyenRow } from './moyen-rows'

export type PoiState = 'free' | 'planned' | 'enRoute'

export interface PoiInput {
	id: string
	name: string
	address: string | null
	poiTypeId: string
	dangerous: boolean
}

export interface PoiChoice extends PoiInput {
	state: PoiState
}

export interface TourInput {
	assetId: string
	head: { poiId: string | null } | null
	stops: { poiId: string }[]
}

export function poiChoices(pois: PoiInput[], tours: TourInput[]): PoiChoice[] {
	const enRoute = new Set(tours.map((tour) => tour.head?.poiId))
	const planned = new Set(tours.flatMap((tour) => tour.stops.map((stop) => stop.poiId)))
	return pois
		.map((poi) => ({
			...poi,
			state: enRoute.has(poi.id)
				? ('enRoute' as const)
				: planned.has(poi.id)
					? ('planned' as const)
					: ('free' as const),
		}))
		.sort((a, b) => a.name.localeCompare(b.name, 'fr'))
}

export interface MoyenFilter {
	profile: string
	teamId: string
	statusId: string
}

// '' means « all » on each axis; `NO_TEAM` picks the Moyens outside any Équipe.
export const NO_TEAM = 'none'

export function filterMoyens(rows: MoyenRow[], filter: MoyenFilter): MoyenRow[] {
	return rows.filter(
		(row) =>
			(!filter.profile || row.profile === filter.profile) &&
			(!filter.teamId || (row.teamId ?? NO_TEAM) === filter.teamId) &&
			(!filter.statusId || row.statusId === filter.statusId),
	)
}

export type PoiStateFilter = 'free' | 'freeAndPlanned' | 'all'

export interface PoiFilter {
	query: string
	state: PoiStateFilter
	// Empty = every Type.
	typeIds: ReadonlySet<string>
	dangerousOnly: boolean
}

const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function filterPois(choices: PoiChoice[], filter: PoiFilter): PoiChoice[] {
	const needle = normalize(filter.query.trim())
	return choices.filter(
		(poi) =>
			(filter.state === 'all' ||
				poi.state === 'free' ||
				(filter.state === 'freeAndPlanned' && poi.state === 'planned')) &&
			(filter.typeIds.size === 0 || filter.typeIds.has(poi.poiTypeId)) &&
			(!filter.dangerousOnly || poi.dangerous) &&
			(!needle || normalize(`${poi.name} ${poi.address ?? ''}`).includes(needle)),
	)
}

export interface ProposalInput {
	tours: {
		assetId: string
		stops: {
			poiId: string
			pinned: boolean
			// A string over the wire: this repo has no tRPC data transformer.
			eta: Date | string | null
			change: 'added' | 'moved' | 'kept'
		}[]
		removedPoiIds: string[]
		totalDurationSeconds: number | null
		totalDistanceMeters: number | null
	}[]
	unassigned: { poiId: string; reason: DistributionUnassignedReason }[]
	excluded: { assetId: string; reason: DistributionExcludedReason }[]
}

// The active Dépêche of a Moyen, as the Routage tab already shows it.
export interface ProposalHead {
	name: string
	eta: number | null
	position: { lat: number; lon: number } | null
}

export interface ProposalPoint {
	key: string
	name: string
	enRoute: boolean
	pinned: boolean
	change: 'added' | 'moved' | null
	eta: number | null
	position: { lat: number; lon: number } | null
}

export interface ProposalCard {
	assetId: string
	assetName: string
	points: ProposalPoint[]
	durationSeconds: number | null
}

interface ProposalContext {
	assetNames: ReadonlyMap<string, string>
	pois: ReadonlyMap<string, { name: string; lat: number | null; lon: number | null }>
	heads: ReadonlyMap<string, ProposalHead>
}

const sum = (values: (number | null)[]) =>
	values.some((value) => value === null)
		? null
		: values.reduce<number>((total, value) => total + (value ?? 0), 0)

type ProposalStop = ProposalInput['tours'][number]['stops'][number]

function stopPoint(
	stop: ProposalStop,
	context: ProposalContext,
	removed: ReadonlySet<string>,
): ProposalPoint {
	const poi = context.pois.get(stop.poiId)
	const change = stop.change === 'added' && removed.has(stop.poiId) ? 'moved' : stop.change
	const located = poi && poi.lat !== null && poi.lon !== null
	return {
		key: stop.poiId,
		name: poi?.name ?? '',
		enRoute: false,
		pinned: stop.pinned,
		change: change === 'kept' ? null : change,
		eta: stop.eta === null ? null : new Date(stop.eta).getTime(),
		position: located ? { lat: poi.lat as number, lon: poi.lon as number } : null,
	}
}

export function buildProposalView(proposal: ProposalInput, context: ProposalContext) {
	const nameOf = (assetId: string) => context.assetNames.get(assetId) ?? ''
	// Taken from one Tournée: « Déplacé » when it shows up in another.
	const removed = new Set(proposal.tours.flatMap((tour) => tour.removedPoiIds))

	const tours = proposal.tours.filter(
		(tour) => tour.stops.length > 0 || context.heads.has(tour.assetId),
	)
	const cards: ProposalCard[] = tours.map((tour) => {
		const head = context.heads.get(tour.assetId)
		const points: ProposalPoint[] = head
			? [{ key: 'head', ...head, enRoute: true, pinned: false, change: null }]
			: []
		for (const stop of tour.stops) points.push(stopPoint(stop, context, removed))
		return {
			assetId: tour.assetId,
			assetName: nameOf(tour.assetId),
			points,
			durationSeconds: tour.totalDurationSeconds,
		}
	})

	const points = cards.flatMap((card) => card.points)
	const etas = points.map((point) => point.eta)
	const known = etas.filter((eta) => eta !== null)
	const planned = new Set(proposal.tours.flatMap((tour) => tour.stops.map((stop) => stop.poiId)))
	return {
		cards,
		poiCount: points.length,
		estimatedEnd: known.length > 0 && known.length === etas.length ? Math.max(...known) : null,
		distanceMeters: cards.length > 0 ? sum(tours.map((tour) => tour.totalDistanceMeters)) : null,
		// What differs from today's Tournées: new or reordered stops, and those dropped.
		changeCount:
			points.filter((point) => point.change !== null).length +
			[...removed].filter((poiId) => !planned.has(poiId)).length,
		unassigned: proposal.unassigned.map((entry) => {
			const poi = context.pois.get(entry.poiId)
			return {
				...entry,
				name: poi?.name ?? '',
				position:
					poi && poi.lat !== null && poi.lon !== null ? { lat: poi.lat, lon: poi.lon } : null,
			}
		}),
		excluded: proposal.excluded.map((entry) => ({ ...entry, name: nameOf(entry.assetId) })),
	}
}

export type ProposalView = ReturnType<typeof buildProposalView>

// Straight segments from the Moyen through its points: `distribution.propose` returns an
// order, not itineraries.
export function proposalGeoJSON(
	cards: ProposalCard[],
	starts: ReadonlyMap<string, { lat: number; lon: number }>,
	colors: ReadonlyMap<string, string>,
) {
	return {
		type: 'FeatureCollection' as const,
		features: cards.flatMap((card) => {
			const start = starts.get(card.assetId)
			const path = [start, ...card.points.map((point) => point.position)].flatMap((point) =>
				point ? [[point.lon, point.lat]] : [],
			)
			if (path.length < 2) return []
			return [
				{
					type: 'Feature' as const,
					geometry: { type: 'LineString' as const, coordinates: path },
					properties: { color: colors.get(card.assetId) ?? '' },
				},
			]
		}),
	}
}
