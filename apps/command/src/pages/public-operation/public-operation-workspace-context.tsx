// The public demo view's own trimmed workspace hook. A
// deliberate sibling of ../operation-workspace/workspace-context.tsx, not a
// reuse of it: that hook's `routeApi` is pinned to the authenticated
// `/app-layout/operations/$operationId` route (getRouteApi), its query list
// carries data no public tab needs (invitations, join/public links,
// organizations), and it owns a pile of *write*-affordance state (draw mode,
// every create/edit/delete dialog) that can never open here — the visitor is
// read-only unconditionally, without depending on an OBSERVER role
// check. Every dialog-opening setter below is therefore a stable no-op: the
// panels below still require the prop (their write affordances are hidden by
// `isReadOnlyViewer`/`canManage`), but nothing
// here ever calls it.
import { useQuery } from '@tanstack/react-query'
import { createContext, useContext, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { resolveAssetStatusLabel } from '@/lib/asset-status-label'
import { authClient } from '@/lib/auth-client'
import { useTRPC } from '@/lib/trpc'
import type { AssetRow, PoiRow } from '@/pages/operation-workspace/dialogs'
import { useMessageDrafts } from '@/pages/operation-workspace/message-drafts'
import type {
	MessageIdentity,
	ThreadTarget,
} from '@/pages/operation-workspace/messages-panel-helpers'
import { useAssetSelection } from '@/pages/operation-workspace/use-asset-selection'
import type { LocateTarget, MapPoint } from '@/pages/operation-workspace/use-map-locate'
import type { MapView } from '@/pages/operation-workspace/view-center'
import type { ZoneRow } from '@/pages/operation-workspace/zone-dialogs'

export type PublicWorkspaceTab = 'equipes' | 'poi' | 'messages' | 'journal' | 'timeTravel'

function usePublicOperationWorkspaceValue(operationId: string) {
	const { t } = useTranslation()
	const trpc = useTRPC()

	const {
		data: operation,
		isError: operationIsError,
		refetch: refetchOperation,
	} = useQuery(trpc.operation.get.queryOptions({ id: operationId }))
	const operationNotFound = operation === null
	// Only for the Calques popover's empty-state copy
	// ("Aucun calque configuré pour {{organizationName}}."); the catalog read
	// itself goes through mapLayer.list (operationId), which is
	// what actually lets this Observer-only visitor see it at all.
	const { data: organization } = useQuery(
		trpc.organization.get.queryOptions(
			{ id: operation?.owningOrganizationId ?? '' },
			{ enabled: !!operation?.owningOrganizationId },
		),
	)
	const {
		data: teams,
		isError: teamsIsError,
		refetch: refetchTeams,
	} = useQuery(trpc.team.list.queryOptions({ operationId }))
	const { data: assets } = useQuery(trpc.asset.list.queryOptions({ operationId }))
	const { data: rawStatuses } = useQuery(trpc.assetStatus.list.queryOptions({ operationId }))
	const statuses = useMemo(
		() => rawStatuses?.map((status) => ({ ...status, label: resolveAssetStatusLabel(t, status) })),
		[rawStatuses, t],
	)
	const { data: assetTypes } = useQuery(trpc.assetType.list.queryOptions({ operationId }))
	const { data: poiTypes } = useQuery(trpc.poiType.list.queryOptions({ operationId }))
	const { data: zoneTypes } = useQuery(trpc.zoneType.list.queryOptions({ operationId }))
	const { data: members } = useQuery(trpc.operationMember.list.queryOptions({ operationId }))
	const { data: activeAssignments } = useQuery(
		trpc.assignment.listActive.queryOptions({ operationId }),
	)

	const { data: session } = authClient.useSession()
	const myMembership = members?.find((m) => m.userId === session?.user.id) ?? null

	// Same derivation as the authenticated hook: the
	// visitor's service account carries no Assignment, so this resolves to
	// the Operation's owning Organization via `myMembership` (single-org demo),
	// which is what makes `canReadMessage` grant it
	// every thread.
	const myAssignment = activeAssignments?.find((a) => a.userId === session?.user.id) ?? null
	const myMessageAsset = myAssignment
		? (assets?.find((a) => a.id === myAssignment.assetId) ?? null)
		: null
	const myMessageIdentity: MessageIdentity | null = myMembership
		? {
				// A signed-in member opens this view with their own account:
				// it stays read-only, like the visitor's.
				role: 'OBSERVER',
				organizationId: myMessageAsset?.organizationId ?? myMembership.organizationId,
				teamId: myMessageAsset?.teamId ?? null,
				assetId: myMessageAsset?.id ?? null,
				hasActiveAssignment: myMessageAsset !== null,
			}
		: null

	const [activeTab, setActiveTab] = useState<PublicWorkspaceTab>('equipes')
	const [pendingMessageThread, setPendingMessageThread] = useState<ThreadTarget | null>(null)
	const messageDrafts = useMessageDrafts()
	function openMessageThread(target: ThreadTarget) {
		setPendingMessageThread(target)
		setActiveTab('messages')
	}

	const selection = useAssetSelection()
	const [filteredOutAssetIds, setFilteredOutAssetIds] = useState<ReadonlySet<string>>(new Set())
	const [centeredAssetId, setCenteredAssetId] = useState<string | null>(null)
	const [hoveredAssetId, setHoveredAssetId] = useState<string | null>(null)
	const [mapBounds, setMapBounds] = useState<MapView | null>(null)
	const [locateTarget, setLocateTarget] = useState<LocateTarget | null>(null)
	const [camera, setCamera] = useState<{ lat: number; lon: number; zoom: number } | undefined>(
		undefined,
	)

	return {
		operationId,
		operation,
		operationNotFound,
		operationIsError,
		refetchOperation,
		organizationName: organization?.name ?? null,
		teams,
		teamsIsError,
		refetchTeams,
		assets,
		statuses,
		assetTypes,
		poiTypes,
		zoneTypes,
		members,
		activeAssignments,
		currentUserId: session?.user.id,
		myMembership,
		myMessageIdentity,
		// Unconditional: a public-link visitor never manages anything nor sees a write affordance,
		// whatever role its service account carries (always OBSERVER today).
		canManageOps: false,
		isReadOnlyViewer: true,
		activeTab,
		setActiveTab,
		pendingMessageThread,
		messageDrafts,
		openMessageThread,
		clearPendingMessageThread: () => setPendingMessageThread(null),
		...selection,
		filteredOutAssetIds,
		setFilteredOutAssetIds,
		centeredAssetId,
		handleViewOnMap: setCenteredAssetId,
		hoveredAssetId,
		setHoveredAssetId,
		mapBounds,
		setMapBounds,
		locateTarget,
		locatePoiOrZone: (kind: 'poi' | 'zone', id: string) => setLocateTarget({ kind, id }),
		// A Message's lieu joint (the Messages panel's `onShowPointOnMap`).
		showOnMap: (_: string | null, point: MapPoint, marker?: boolean) =>
			setLocateTarget({ kind: 'point', ...point, marker }),
		camera,
		handleMapViewStateChange: setCamera,
		// Stable no-ops — see file header. Typed to match the panels'/map's own
		// write-affordance callbacks, never invoked since isReadOnlyViewer/
		// canManage hide every control that would call them.
		drawModeActive: false,
		setDrawModeActive: () => {},
		drawZoneTypeId: null as string | null,
		startZoneDraw: (_zoneTypeId: string) => {},
		cancelZoneDraw: () => {},
		drawPerimeterActive: false,
		setDrawPerimeterActive: () => {},
		debugPositionsAssetId: null as string | null,
		setDebugPositionsAssetId: (_assetId: string | null) => {},
		setDeletingPoi: (_poi: PoiRow | null) => {},
		setAssigningPoi: (_poi: PoiRow | null) => {},
		setEditingPoi: (_poi: PoiRow | null) => {},
		setEditingAsset: (_asset: AssetRow | null) => {},
		setDeletingAsset: (_asset: AssetRow | null) => {},
		setAssigningPoiToAssetIds: (_assetIds: string[]) => {},
		setDeletingZone: (_zone: ZoneRow | null) => {},
		setEditingZone: (_zone: ZoneRow | null) => {},
		setDeletingAssetIds: (_assetIds: string[]) => {},
	}
}

export type PublicOperationWorkspaceValue = ReturnType<typeof usePublicOperationWorkspaceValue>

const PublicOperationWorkspaceContext = createContext<PublicOperationWorkspaceValue | null>(null)

export function useProvidePublicOperationWorkspace(
	operationId: string,
): PublicOperationWorkspaceValue {
	return usePublicOperationWorkspaceValue(operationId)
}

export function PublicOperationWorkspaceProvider({
	value,
	children,
}: {
	value: PublicOperationWorkspaceValue
	children: React.ReactNode
}) {
	return (
		<PublicOperationWorkspaceContext.Provider value={value}>
			{children}
		</PublicOperationWorkspaceContext.Provider>
	)
}

export function usePublicOperationWorkspace(): PublicOperationWorkspaceValue {
	const value = useContext(PublicOperationWorkspaceContext)
	if (!value) {
		throw new Error(
			'usePublicOperationWorkspace must be used within PublicOperationWorkspaceProvider',
		)
	}
	return value
}
