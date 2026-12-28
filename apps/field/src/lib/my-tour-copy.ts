// The crew's own Tournée, kept on the phone so the app reopened without
// network still shows the route, the numbers, the totals and the list (screen 8 of
// docs/design-refs/2634-tournee-mobile/).
//
// A separate entry rather than more paths in `PERSISTED_QUERY_PATHS` (query-persistence.ts):
// `tour.list` and `poiAssignment.listRoutes` cover every Moyen of the Operation, and a leg
// can start at another Moyen's position. Only this Moyen's Tour, its current Dépêche and
// that Dépêche's route are written here.
//
// Pure apart from the three storage calls at the bottom; `useMyTourCopy` does the wiring.
import AsyncStorage from '@react-native-async-storage/async-storage'

import { QUERY_CACHE_MAX_AGE_MS } from './query-persistence'
import type { RouterOutputs } from './trpc'

const MY_TOUR_COPY_STORAGE_KEY = 'faufil-field-my-tour'

// Bumped by hand when the stored shape changes: an older copy is then ignored.
const MY_TOUR_COPY_VERSION = 1

// Same bound as the rest of the offline cache.
export const MY_TOUR_COPY_MAX_AGE_MS = QUERY_CACHE_MAX_AGE_MS

// Whom the copy belongs to. A change of any field throws the copy away.
export interface MyTourScope {
	server: string
	userId: string
	operationId: string
	assetId: string
}

interface DispatchLike {
	id: string
	assetId: string
}
interface TourLike {
	assetId: string
	head: DispatchLike | null
	stops: unknown[]
	legs: unknown[] | null
}
interface RouteLike {
	poiAssignmentId: string
}

type ServerTour = RouterOutputs['tour']['list'][number]
type ServerDestination = NonNullable<RouterOutputs['poiAssignment']['myCurrent']>
type ServerRoute = RouterOutputs['poiAssignment']['listRoutes'][number]

export interface MyTourCopy<
	T extends TourLike = ServerTour,
	D extends DispatchLike = ServerDestination,
	R extends RouteLike = ServerRoute,
> {
	version: number
	savedAt: number
	scope: MyTourScope
	tour: T
	destination: D | null
	routes: R[]
}

interface BuildInputs<T extends TourLike, D extends DispatchLike, R extends RouteLike> {
	scope: MyTourScope
	tours: T[] | undefined
	destination: D | null | undefined
	routes: R[] | undefined
	now: number
}

// What to write after a server answer, or null when this Moyen has no Tour left (the copy is
// then erased).
export function buildMyTourCopy<T extends TourLike, D extends DispatchLike, R extends RouteLike>({
	scope,
	tours,
	destination,
	routes,
	now,
}: BuildInputs<T, D, R>): MyTourCopy<T, D, R> | null {
	const tour = tours?.find((candidate) => candidate.assetId === scope.assetId)
	if (!tour || (tour.head === null && tour.stops.length === 0)) return null
	const myDestination = destination?.assetId === scope.assetId ? destination : null
	const dispatchIds = new Set([tour.head?.id, myDestination?.id].filter(Boolean))
	return {
		version: MY_TOUR_COPY_VERSION,
		savedAt: now,
		scope,
		tour,
		destination: myDestination,
		routes: (routes ?? []).filter((route) => dispatchIds.has(route.poiAssignmentId)),
	}
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null
}

function isScope(value: unknown): value is MyTourScope {
	return (
		isObject(value) &&
		typeof value.server === 'string' &&
		typeof value.userId === 'string' &&
		typeof value.operationId === 'string' &&
		typeof value.assetId === 'string'
	)
}

function isTour(value: unknown): boolean {
	return (
		isObject(value) &&
		typeof value.assetId === 'string' &&
		(value.head === null || isObject(value.head)) &&
		Array.isArray(value.stops) &&
		(value.legs === null || Array.isArray(value.legs))
	)
}

// An unreadable copy, or one of an older format, reads as no copy: the app opens without it.
export function parseMyTourCopy(raw: string | null): MyTourCopy | null {
	if (!raw) return null
	let value: unknown
	try {
		value = JSON.parse(raw)
	} catch {
		return null
	}
	if (
		!isObject(value) ||
		value.version !== MY_TOUR_COPY_VERSION ||
		typeof value.savedAt !== 'number' ||
		!isScope(value.scope) ||
		!isTour(value.tour) ||
		!(value.destination === null || isObject(value.destination)) ||
		!Array.isArray(value.routes)
	) {
		return null
	}
	return value as unknown as MyTourCopy
}

// The copy if it still belongs to this account, server, Operation and Moyen, and is under
// 7 days old. `assetId: null` = the Moyen isn't known yet, which doesn't rule the copy out.
export function usableMyTourCopy<C extends MyTourCopy<TourLike, DispatchLike, RouteLike>>(
	copy: C,
	scope: Omit<MyTourScope, 'assetId'> & { assetId: string | null },
	now: number,
): C | null {
	if (now - copy.savedAt > MY_TOUR_COPY_MAX_AGE_MS) return null
	if (copy.scope.server !== scope.server) return null
	if (copy.scope.userId !== scope.userId) return null
	if (copy.scope.operationId !== scope.operationId) return null
	if (scope.assetId !== null && copy.scope.assetId !== scope.assetId) return null
	return copy
}

export async function loadMyTourCopy(): Promise<MyTourCopy | null> {
	try {
		return parseMyTourCopy(await AsyncStorage.getItem(MY_TOUR_COPY_STORAGE_KEY))
	} catch {
		return null
	}
}

export async function saveMyTourCopy(
	copy: MyTourCopy<TourLike, DispatchLike, RouteLike>,
): Promise<void> {
	await AsyncStorage.setItem(MY_TOUR_COPY_STORAGE_KEY, JSON.stringify(copy))
}

export async function clearMyTourCopy(): Promise<void> {
	await AsyncStorage.removeItem(MY_TOUR_COPY_STORAGE_KEY)
}
