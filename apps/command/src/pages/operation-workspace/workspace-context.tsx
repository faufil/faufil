import { useMutation, useQuery } from '@tanstack/react-query'
import { getRouteApi, useNavigate } from '@tanstack/react-router'
import { useSubscription } from '@trpc/tanstack-react-query'
import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { resolveAssetStatusLabel } from '@/lib/asset-status-label'
import { authClient } from '@/lib/auth-client'
import { canManageOperation, canManageOrg, isReadOnlyRole } from '@/lib/authorization'
import { workspaceOperationRefetchInterval } from '@/lib/operation-opening'
import { getTrpcErrorCode } from '@/lib/query-error-handling'
import { useTRPC } from '@/lib/trpc'

import type { AssetRow, PoiRow } from './dialogs'
import { useMapPointPick } from './map-point-pick'
import { useMessageDrafts } from './message-drafts'
import type { ThreadTarget } from './messages-panel-helpers'
import { useMissingPositionFilter } from './missing-position-filter'
import type { PendingThread } from './pending-thread'
import { revealingMapLocate, usePhoneWorkspace } from './phone/use-phone-workspace'
import { selfChangedToast } from './self-changed-toast'
import { useAssetSelection } from './use-asset-selection'
import { useImportBatches } from './use-import-batches'
import { useLayerWorkspace } from './use-layer-workspace'
import { useMapLocate } from './use-map-locate'
import type { MapView } from './view-center'
import type { ZoneRow } from './zone-dialogs'

const routeApi = getRouteApi('/app-layout/operations/$operationId')

// Pulled out of the hook below so the "don't fire enterWorkspace before
// membership is known, and don't fire it at all for a non-member" rule is
// unit-testable without mounting the whole workspace (router, tRPC, auth
// client, a dozen queries). `membershipResolved` is `members !== undefined`;
// `isMember` is `myMembership !== null`.
export function shouldEnterWorkspace(membershipResolved: boolean, isMember: boolean): boolean {
	return membershipResolved && isMember
}

// The Operation workspace's tabs are separate route components, but they share one pile of
// mutable UI state (selection, hover, draw mode, the open dialogs) and one set of entity queries
// with the map. It lives in this hook, handed to the panels and map through the context below,
// so no tab re-fetches or re-owns it. Time-travel state is NOT here: it belongs to the map layout.
function useOperationWorkspaceValue() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const navigate = useNavigate()
	const { operationId } = routeApi.useParams()
	const { lat, lon, zoom } = routeApi.useSearch()

	const {
		data: operation,
		isError: operationIsError,
		refetch: refetchOperation,
	} = useQuery(
		trpc.operation.get.queryOptions(
			{ id: operationId },
			{
				// FORBIDDEN or NOT_FOUND reach the route's RouteError: this query gates
				// the route. Other errors stay `isError`, with a Retry. No toast.
				throwOnError: (error) => {
					const code = getTrpcErrorCode(error)
					return code === 'FORBIDDEN' || code === 'NOT_FOUND'
				},
				meta: { suppressErrorToast: true },
				// Every 30 s in preparation; at the planned end, then every 30 s until it is closed.
				refetchInterval: (query) => workspaceOperationRefetchInterval(query.state.data, Date.now()),
			},
		),
	)
	// `undefined` is loading, `null` (`operation.get` on a missing id) is missing.
	const operationNotFound = operation === null
	// Nothing else is asked before the Operation itself answered: a refused
	// Operation used to fire a dozen more refused queries, one toast each.
	const ready = { enabled: !!operation }
	const input = { operationId }
	const { data: organization } = useQuery(
		trpc.organization.get.queryOptions(
			{ id: operation?.owningOrganizationId ?? '' },
			{ enabled: !!operation?.owningOrganizationId },
		),
	)
	const {
		data: teams,
		isLoading: teamsLoading,
		isError: teamsIsError,
		refetch: refetchTeams,
	} = useQuery(trpc.team.list.queryOptions(input, ready))
	const { data: assets, isLoading: assetsLoading } = useQuery(
		trpc.asset.list.queryOptions(input, ready),
	)
	const { data: rawStatuses } = useQuery(trpc.assetStatus.list.queryOptions(input, ready))
	const statuses = useMemo(
		() => rawStatuses?.map((status) => ({ ...status, label: resolveAssetStatusLabel(t, status) })),
		[rawStatuses, t],
	)
	const { data: assetTypes } = useQuery(trpc.assetType.list.queryOptions(input, ready))
	const { data: poiTypes } = useQuery(trpc.poiType.list.queryOptions(input, ready))
	const { data: zoneTypes } = useQuery(trpc.zoneType.list.queryOptions(input, ready))
	const { data: members } = useQuery(trpc.operationMember.list.queryOptions(input, ready))
	const { data: activeAssignments } = useQuery(
		trpc.assignment.listActive.queryOptions(input, ready),
	)
	const { data: organizations } = useQuery(
		trpc.operation.organizations.queryOptions({ id: operationId }, ready),
	)
	const { data: session } = authClient.useSession()
	const myMembership = members?.find((m) => m.userId === session?.user.id) ?? null
	const canManageOps = canManageOperation(myMembership?.role)
	// The server lists join links and pending invitations for
	// Admin and Editor only, so nobody else asks.
	const staff = { enabled: canManageOps }
	const { data: invitations } = useQuery(trpc.operationInvitation.list.queryOptions(input, staff))
	const { data: joinLinks } = useQuery(trpc.operationJoinLink.list.queryOptions(input, staff))
	// The one central "I am read-only" derivation
	// every panel's write affordance consumes, instead of each re-testing
	// `role === 'OBSERVER'` on its own account.
	const isReadOnlyViewer = isReadOnlyRole(myMembership?.role)
	const isOperationAdmin = myMembership?.role === 'ADMIN'
	// The public-link list carries plaintext secrets (TRAINING
	// links): Admin-only, same as the server (operationPublicLinkRouter.list).
	const { data: publicLinks } = useQuery(
		trpc.operationPublicLink.list.queryOptions(input, { enabled: isOperationAdmin }),
	)

	// The caller's own Message identity, mirroring the server's
	// `resolveMessageIdentityOrNull` (an active Assignment's Asset wins over the
	// Operation Role's reference Organization) so `canReadMessage`/`canWriteMessage`
	// agree with the server client-side. `null` while membership hasn't loaded yet.
	const myAssignment = activeAssignments?.find((a) => a.userId === session?.user.id) ?? null
	const myMessageAsset = myAssignment
		? (assets?.find((a) => a.id === myAssignment.assetId) ?? null)
		: null
	const myMessageIdentity = myMembership
		? {
				role: myMembership.role,
				organizationId: myMessageAsset?.organizationId ?? myMembership.organizationId,
				teamId: myMessageAsset?.teamId ?? null,
				assetId: myMessageAsset?.id ?? null,
				hasActiveAssignment: myMessageAsset !== null,
			}
		: null

	// A "Message" action outside the Messages panel (Équipes, the map's bubble, Fichiers) hands
	// the thread to `OperationMessagesTab` through a navigate; the panel consumes it once mounted
	// and clears it, so switching tabs away and back doesn't re-open it.
	const [pendingMessageThread, setPendingMessageThread] = useState<PendingThread | null>(null)
	// Drafts and « Choisir sur la carte » live here, above the tab routes: they outlive the panel.
	const messageDrafts = useMessageDrafts()
	const mapPointPick = useMapPointPick()
	function openMessageThread(target: ThreadTarget, focusMessageId?: string) {
		setPendingMessageThread({ ...target, focusMessageId })
		navigate({
			to: '/operations/$operationId/messages',
			params: { operationId },
			search: (prev) => prev,
		})
	}

	// Log an OPERATION_PC_SESSION_STARTED Journal entry once per Operation
	// entered. Silent, best-effort (failures stay isolated) — `meta.suppressErrorToast`
	// (main.tsx) keeps that promise: this used to leak a global "Rôle insuffisant"
	// toast on every FORBIDDEN, which is the *expected* outcome for an Organization
	// Admin opening an Operation they aren't a member of (canSelfPromote below).
	const enterWorkspace = useMutation(
		trpc.operation.enterWorkspace.mutationOptions({ meta: { suppressErrorToast: true } }),
	)
	// `members` (operationMember.list, above) is `undefined` until that query
	// resolves; firing before then can't yet tell a member from a non-member, and
	// firing for a confirmed non-member is a pointless FORBIDDEN round-trip on every visit.
	const membershipResolved = members !== undefined
	const isMember = myMembership !== null
	const shouldEnter = shouldEnterWorkspace(membershipResolved, isMember)
	// biome-ignore lint/correctness/useExhaustiveDependencies: intentionally excludes `enterWorkspace` (a fresh useMutation object every render) — fires once per Operation entered, once membership is resolved
	useEffect(() => {
		if (!shouldEnter) return
		enterWorkspace.mutate({ operationId, source: 'pc' })
	}, [operationId, shouldEnter])

	// A Moyen's arrival at its destination shows an informational toast.
	// A self-service asset switch shows the same kind of informational,
	// no-action toast (replacing the old Approve/Refuse one this used to carry
	// for the removed Asset Change Request).
	useSubscription(
		trpc.realtime.subscribe.subscriptionOptions(
			{ operationId },
			{
				enabled: ready.enabled,
				// The stream ends once access is gone. Reading the Operation again
				// leaves it the usual way: FORBIDDEN opens the route's error, UNAUTHORIZED
				// the login (main.tsx).
				onError: (error) => {
					const code = getTrpcErrorCode(error)
					if (code === 'FORBIDDEN' || code === 'UNAUTHORIZED') void refetchOperation()
				},
				onData: (event) => {
					if (event.type === 'poiAssignment.arrived') {
						toast(
							t('workspace.poiAssignment.arrivedToast', {
								assetName: event.assetName,
								destinationName: event.destinationName,
							}),
						)
						return
					}
					if (event.type === 'assignment.selfChanged') {
						const { key, values } = selfChangedToast(event)
						toast(t(key, values))
					}
				},
			},
		),
	)

	const selection = useAssetSelection()
	const [centeredAssetId, setCenteredAssetId] = useState<string | null>(null)
	const [deletingPoi, setDeletingPoi] = useState<PoiRow | null>(null)
	const [assigningPoi, setAssigningPoi] = useState<PoiRow | null>(null)
	const [editingPoi, setEditingPoi] = useState<PoiRow | null>(null)
	const [editingAsset, setEditingAsset] = useState<AssetRow | null>(null)
	const [deletingAsset, setDeletingAsset] = useState<AssetRow | null>(null)
	const [assigningPoiToAssetIds, setAssigningPoiToAssetIds] = useState<string[]>([])
	const [drawModeActive, setDrawModeActive] = useState(false)
	const [drawZoneTypeId, setDrawZoneTypeId] = useState<string | null>(null)
	// Same terra-draw instance and canvas as the Zone drawing above, so
	// only one of the two is ever active (startZoneDraw/startPerimeterDraw cancel each other).
	const [drawPerimeterActive, setDrawPerimeterActive] = useState(false)
	const [deletingZone, setDeletingZone] = useState<ZoneRow | null>(null)
	const [editingZone, setEditingZone] = useState<ZoneRow | null>(null)
	const [deletingAssetIds, setDeletingAssetIds] = useState<string[]>([])
	const [debugPositionsAssetId, setDebugPositionsAssetId] = useState<string | null>(null)
	const [hoveredAssetId, setHoveredAssetId] = useState<string | null>(null)
	// Published by the Coordination panel while it is mounted (empty otherwise).
	const [filteredOutAssetIds, setFilteredOutAssetIds] = useState<ReadonlySet<string>>(new Set())
	// The map's viewport bounds, in memory only (in the URL it would go stale in another window
	// size). `null` until OperationMap reported once (fresh mount, POI tab reached by URL).
	const [mapBounds, setMapBounds] = useState<MapView | null>(null)
	// The Lot importé the POI tab asked the map to frame (consumed by the map).
	const [frameImportBatchId, setFrameImportBatchId] = useState<string | null>(null)
	const phone = usePhoneWorkspace(operationId, selection)
	const mapLocate = revealingMapLocate(
		useMapLocate(operationId, selection.selectOnly),
		phone.phoneSheet.revealMap,
	)

	// Zone drawing and Périmètre drawing share the same map canvas and
	// terra-draw instance (operation-map.tsx), so only one can ever be active: starting
	// either cancels the other rather than leaving two half-open draw sessions.
	function startZoneDraw(zoneTypeId: string) {
		setDrawPerimeterActive(false)
		setDrawZoneTypeId(zoneTypeId)
		setDrawModeActive(true)
	}
	function cancelZoneDraw() {
		setDrawModeActive(false)
		setDrawZoneTypeId(null)
	}
	// The Périmètre is edited from Réglages, a route with no map mounted
	// (router.tsx) — starting its draw mode therefore also navigates
	// to a map tab, same cross-route handoff as openMessageThread above.
	function startPerimeterDraw() {
		setDrawModeActive(false)
		setDrawZoneTypeId(null)
		setDrawPerimeterActive(true)
		navigate({
			to: '/operations/$operationId/poi',
			params: { operationId },
			search: (prev) => prev,
		})
	}
	const cancelPerimeterDraw = () => setDrawPerimeterActive(false)

	function handleViewOnMap(assetId: string) {
		phone.phoneSheet.revealMap()
		setCenteredAssetId(assetId)
	}
	function handleMapViewStateChange(state: { lat: number; lon: number; zoom: number }) {
		// `to: '.'` (stay on the matched route), not `from: '/operations/$operationId'`:
		// without a `to`, TanStack Router uses `from` as the destination, which sent every camera
		// move bouncing to /equipes since child tab routes and an index redirect came in.
		navigate({
			to: '.',
			search: (prev) => ({ ...prev, lat: state.lat, lon: state.lon, zoom: state.zoom }),
			replace: true,
		})
	}

	const readOnly = !operation?.owningOrganizationId
	const canSelfPromote = !myMembership && canManageOrg(organization?.myRole)

	return {
		operationId,
		lat,
		lon,
		zoom,
		operation,
		operationNotFound,
		operationIsError,
		refetchOperation,
		organization,
		teams,
		teamsLoading,
		teamsIsError,
		refetchTeams,
		assets,
		assetsLoading,
		statuses,
		assetTypes,
		poiTypes,
		zoneTypes,
		members,
		invitations,
		joinLinks,
		publicLinks,
		activeAssignments,
		organizations,
		currentUserId: session?.user.id,
		userEmail: session?.user.email,
		myMembership,
		canManageOps,
		isReadOnlyViewer,
		myMessageIdentity,
		pendingMessageThread,
		messageDrafts,
		mapPointPick,
		openMessageThread,
		clearPendingMessageThread: () => setPendingMessageThread(null),
		isOperationAdmin,
		canSelfPromote,
		readOnly,
		...selection,
		centeredAssetId,
		handleViewOnMap,
		drawModeActive,
		setDrawModeActive,
		drawZoneTypeId,
		setDrawZoneTypeId,
		startZoneDraw,
		cancelZoneDraw,
		drawPerimeterActive,
		setDrawPerimeterActive,
		startPerimeterDraw,
		cancelPerimeterDraw,
		debugPositionsAssetId,
		setDebugPositionsAssetId,
		hoveredAssetId,
		setHoveredAssetId,
		filteredOutAssetIds,
		setFilteredOutAssetIds,
		deletingPoi,
		setDeletingPoi,
		assigningPoi,
		setAssigningPoi,
		editingPoi,
		setEditingPoi,
		editingAsset,
		setEditingAsset,
		deletingAsset,
		setDeletingAsset,
		assigningPoiToAssetIds,
		setAssigningPoiToAssetIds,
		deletingZone,
		setDeletingZone,
		editingZone,
		setEditingZone,
		deletingAssetIds,
		setDeletingAssetIds,
		handleMapViewStateChange,
		mapBounds,
		setMapBounds,
		...mapLocate,
		...phone, // the panel's height, the layout and « Sélectionner » on a phone
		layerWorkspace: useLayerWorkspace(operationId, session?.user.id),
		// The Lots importés live in the POI tab; the map reads which are hidden.
		importBatches: useImportBatches({ operationId, currentUserId: session?.user.id, ...ready }),
		frameImportBatchId,
		setFrameImportBatchId,
		missingPositionFilter: useMissingPositionFilter(), // « Voir les autres » on the banner
	}
}

export type OperationWorkspaceValue = ReturnType<typeof useOperationWorkspaceValue>

const OperationWorkspaceContext = createContext<OperationWorkspaceValue | null>(null)

// Builds the shared workspace value and provides it. Returns the value too, so
// the parent shell can render the dialogs (which read the same open-state) and
// guard on `operation` before mounting the tab Outlet.
export function useProvideOperationWorkspace(): OperationWorkspaceValue {
	return useOperationWorkspaceValue()
}

export function OperationWorkspaceProvider({
	value,
	children,
}: {
	value: OperationWorkspaceValue
	children: React.ReactNode
}) {
	return (
		<OperationWorkspaceContext.Provider value={value}>
			{children}
		</OperationWorkspaceContext.Provider>
	)
}

// The map is also mounted by the public space, which has no workspace.
export function useOptionalOperationWorkspace(): OperationWorkspaceValue | null {
	return useContext(OperationWorkspaceContext)
}

export function useOperationWorkspace(): OperationWorkspaceValue {
	const value = useContext(OperationWorkspaceContext)
	if (!value)
		throw new Error('useOperationWorkspace must be used within OperationWorkspaceProvider')
	return value
}
