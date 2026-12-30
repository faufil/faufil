import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import { useFieldSession } from '../hooks/useFieldSession'
import { useMapScreenRealtime } from '../hooks/useMapScreenRealtime'
import { useMoyensWithReceived } from '../hooks/useReceivedRecords'
import { resolveAssignmentState } from '../lib/assignment-state'
import {
	buildZoneTypeById,
	filterPoisWithCoords,
	selectActiveZones,
} from '../lib/map-screen-geometry'
import { buildPoiTypeById } from '../lib/poi-types'
import { useTRPC } from '../lib/trpc'

type OperationRole = string

interface PermissionInputs {
	myRole: OperationRole | null | undefined
	fieldPoiCreationEnabled: boolean | undefined
	fieldPoiSelfAssignmentEnabled: boolean | undefined
}

function isManager(myRole: OperationRole | null | undefined): boolean {
	return myRole === 'ADMIN' || myRole === 'EDITOR'
}

// Creation and « Y aller » show only when the caller would succeed:
// Admin/Éditeur always, Membre only while that gesture's own Operation toggle is on.
export function resolveMapPermissions({
	myRole,
	fieldPoiCreationEnabled,
	fieldPoiSelfAssignmentEnabled,
}: PermissionInputs) {
	// ACTEUR was authorized server-side (Membre parity) but never saw the
	// button: the client tested only MEMBER. An OBSERVER still doesn't see it.
	const fieldCreator = myRole === 'MEMBER' || myRole === 'ACTEUR'
	return {
		canCreatePoi: isManager(myRole) || (fieldCreator && fieldPoiCreationEnabled === true),
		// "M'assigner" also needs the caller to have a current Asset to
		// self-assign in the first place (checked by the caller).
		canSelfAssignPoi:
			isManager(myRole) || (myRole === 'MEMBER' && fieldPoiSelfAssignmentEnabled === true),
		// « Annuler le trajet »: the role floor alone (never Observateur); ending a
		// dispatch doesn't depend on the self-assignment toggle.
		canUnassign: myRole != null && myRole !== 'OBSERVER',
	}
}

// Every query the map screen reads, the permission gates derived from
// them, and the memoized collections that feed the map's GeoJSON sources. Listings poll
// every 15s as a fallback and most also push live over the merged field channel,
// wired by useMapScreenRealtime.
export function useMapScreenData(operationId: string) {
	const trpc = useTRPC()
	const poiQuery = trpc.poi.list.queryOptions({ operationId }, { refetchInterval: 15_000 })
	const { data: pois } = useQuery(poiQuery)
	const { data: poiTypes } = useQuery(trpc.poiType.list.queryOptions({ operationId }))
	const { data: operation } = useQuery(trpc.operation.get.queryOptions({ id: operationId }))
	const { data: myRole } = useQuery(trpc.operationMember.myRole.queryOptions({ operationId }))
	// The current user id, to decide whether they authored a given POI
	// (the author branch of canModifyPoi, mirroring the server's own rule).
	const { session } = useFieldSession()
	const currentUserId = session?.user?.id ?? null
	const myAssignmentQuery = useQuery(trpc.assignment.myCurrent.queryOptions({ operationId }))
	const { data: activeDispatches } = useQuery(
		trpc.poiAssignment.listActive.queryOptions({ operationId }, { refetchInterval: 15_000 }),
	)
	// One marker per Moyen (Asset Type icon, tinted by Status color), icon+color resolved
	// server-side; includes the caller's own Moyen (see the procedure's own comment).
	const { data: serverMoyens } = useQuery(
		trpc.position.listMyOrganizationCurrentAssets.queryOptions(
			{ operationId },
			{ refetchInterval: 15_000 },
		),
	)
	// The Moyen detail sheet's crew + status, from the roster TeamRoster already
	// queries (cache hit), crossed by assetId.
	const { data: roster } = useQuery(
		trpc.assignment.listMyOrganizationRoster.queryOptions({ operationId }),
	)
	// Zone changes aren't part of `subscribeField`'s realtime union, so the 15s
	// poll is this query's only refresh path (an accepted fallback).
	const { data: zones } = useQuery(
		trpc.zone.list.queryOptions({ operationId }, { refetchInterval: 15_000 }),
	)
	const { data: zoneTypes } = useQuery(trpc.zoneType.list.queryOptions({ operationId }))
	const { data: myDestination } = useQuery(
		trpc.poiAssignment.myCurrent.queryOptions({ operationId }, { refetchInterval: 15_000 }),
	)
	// operation-wide like App PC's own `poiAssignmentRoutes` query; filtered
	// client-side to the caller's own active destination (useMyRoute). Every route in
	// an Operation is already visible to every participating Organization, unlike Position.
	const { data: poiAssignmentRoutes } = useQuery(
		trpc.poiAssignment.listRoutes.queryOptions({ operationId }, { refetchInterval: 15_000 }),
	)
	// The four merged-channel subscriptions (teammate positions, POI
	// create/update/delete, dispatch created/acknowledged/unassigned/arrived
	// Route status) live together in one hook — see its
	// own comment for the "live push + polling fallback" convention every query above
	// still relies on.
	useMapScreenRealtime({ operationId })
	const moyens = useMoyensWithReceived(operationId, serverMoyens) // Newer by SMS or beacon

	const permissions = resolveMapPermissions({
		myRole,
		fieldPoiCreationEnabled: operation?.fieldPoiCreationEnabled,
		fieldPoiSelfAssignmentEnabled: operation?.fieldPoiSelfAssignmentEnabled,
	})

	// These collections feed the map's GeoJSON sources and MUST be memoized: MapScreen
	// re-renders at up to ~60 Hz, and a fresh reference each render makes MapLibre
	// re-upload the FeatureCollection every frame, which ran a 2 GB iPhone 7 out of
	// memory (std::bad_alloc) ~40 s into an operation and made the route flicker.
	const poiTypeById = useMemo(() => buildPoiTypeById(poiTypes), [poiTypes])
	// The catalog as the creation flow needs it. Already ordered by the server,
	// so "the first three" on the rail is a real, stable answer.
	const flowPoiTypes = useMemo(
		() =>
			(poiTypes ?? []).map((poiType) => ({
				id: poiType.id,
				name: poiType.name,
				color: poiType.color,
				dangerous: poiType.dangerous,
				icon: poiType.icon,
			})),
		[poiTypes],
	)
	const dispatchedPoiIds = useMemo(
		() =>
			new Set(
				(activeDispatches ?? [])
					.map((dispatch) => dispatch.poiId)
					.filter((poiId): poiId is string => poiId !== null),
			),
		[activeDispatches],
	)
	const poisWithCoords = useMemo(() => filterPoisWithCoords(pois), [pois])
	// Matches App PC's own `operation-map.tsx` client-side filter: a raised
	// (`levé`) zone would otherwise still render here.
	const activeZones = useMemo(() => selectActiveZones(zones), [zones])
	const zoneTypeById = useMemo(() => buildZoneTypeById(zoneTypes), [zoneTypes])

	return {
		poiQueryKey: poiQuery.queryKey,
		pois,
		poiTypes,
		operation,
		myRole,
		currentUserId,
		myCurrentAssignment: myAssignmentQuery.data,
		assignmentState: resolveAssignmentState(myAssignmentQuery),
		moyens,
		roster,
		myDestination,
		poiAssignmentRoutes,
		...permissions,
		poiTypeById,
		flowPoiTypes,
		dispatchedPoiIds,
		poisWithCoords,
		activeZones,
		zoneTypeById,
	}
}

export type MapScreenData = ReturnType<typeof useMapScreenData>
