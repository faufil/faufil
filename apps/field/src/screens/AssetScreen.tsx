import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { RefreshControl, ScrollView } from 'react-native'

import { AccountInfoCard } from '../components/AccountInfoCard'
import { AssignmentCard } from '../components/AssignmentCard'
import { DestinationSection } from '../components/DestinationSection'
import { DiagnosticsSection } from '../components/DiagnosticsSection'
import { NoAssetMeCard } from '../components/NoAssetPrompts'
import { QueryLoadPlaceholder } from '../components/QueryLoadPlaceholder'
import { RestoredCacheNotice } from '../components/RestoredCacheNotice'
import { TargetAssetDestinationBanner } from '../components/TargetAssetDestination'
import { TeamRoster } from '../components/TeamRoster'
import { ToastHost } from '../components/ToastHost'
import { useAssetStatusChange } from '../hooks/useAssetStatusChange'
import type { FieldOutboxApi } from '../hooks/useFieldOutbox'
import { useFieldRealtimeEvent } from '../hooks/useFieldRealtimeEvent'
import { useTargetAssetDestination } from '../hooks/useTargetAssetDestination'
import type { LocationReading } from '../lib/location/types'
import { classifySendFailure } from '../lib/poi-outbox-drain'
import { resolveQueryLoadState } from '../lib/query-load-state'
import { useTRPC } from '../lib/trpc'
import { spacing, themedStyles } from '../theme'

interface Props {
	operationId: string
	lastReading: LocationReading | null
	// "Voir le trajet": only the Map tab draws the route, so this switches
	// tabs. A prop (MainTabs owns `navigation`), so tests need no NavigationContainer.
	onViewRoute: () => void
	// "localiser sur la carte" from the roster below: same precedent as `onViewRoute`
	// above, with the located Asset's identity/crew so MapScreen can try to center on it.
	onLocateAsset: (assetId: string, assetName: string, crewUserIds: string[]) => void
	// "Localiser" from this screen's PoiDestinationSheet: no camera here, so the POI
	// is handed up to MainTabs the way `onLocateAsset` above hands up a located Asset.
	onLocatePoi: (poi: { id: string; lat: number; lon: number }) => void
	// The shared outbox (MainTabs): status changes, "Je suis arrivé".
	outbox: FieldOutboxApi
	// Cuts native position emission immediately and locally, called the
	// moment "Indisponible" is requested, independent of whether the queued status write
	// has reached the server yet (`usePositionTracking`'s own `cutEmissionNow`, owned by
	// MainTabs alongside `tracking` itself).
	onPauseNow: () => void
	meRows?: ReactNode // Position and « Partir en solo » in the Moi card (MainTabs)
}

// The telemetry surfaces moved to the "Plus" tab's Transmission card.
// Tracking (usePositionTracking) lives up in MainTabs — it must survive
// navigating between tabs, beyond the life of this particular tab.
// This screen only displays the already-resolved assignment, plus the
// tracking status it's handed. There is no permission-denied
// overlay (denying location degrades the app, it does not block it).
// Each card owns its own state: AssignmentCard (with the status drawer),
// DestinationSection (banner and sheet), and useAssetStatusChange for the status writes.
export function AssetScreen({
	operationId,
	lastReading,
	onViewRoute,
	onLocateAsset,
	onLocatePoi,
	outbox,
	onPauseNow,
	meRows,
}: Props) {
	const styles = useStyles()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const assignmentQuery = trpc.assignment.myCurrent.queryOptions(
		{ operationId },
		// Only poll the waiting state: once a Moyen is assigned, no need to re-check.
		{ refetchInterval: (query) => (query.state.data ? false : 15_000) },
	)
	const assignmentResult = useQuery(assignmentQuery)
	const { data: assignment } = assignmentResult
	// Three situations, not one boolean. Once a Moyen arrived, it stays
	// through a failed refetch (server down, status change queued) unless the server refused it.
	const assignmentLoadState = resolveQueryLoadState(assignmentResult)
	const assignmentRefused = classifySendFailure(assignmentResult.error).kind === 'give-up'

	// The same Operation-wide roster query TeamRoster (rendered further down this
	// same screen) already polls, read again here rather than threaded down as a prop —
	// identical queryKey, so this is a cache hit in practice, not a second request. Feeds
	// the Moi card's crew line below.
	const rosterQuery = trpc.assignment.listMyOrganizationRoster.queryOptions(
		{ operationId },
		{ refetchInterval: 15_000 },
	)
	const { data: roster } = useQuery(rosterQuery)

	// Logs `OPERATION_FIELD_SESSION_STARTED` the first time this User is resolved
	// into an active Assignment (not at login, nor on the Operation picker), like App PC's
	// `operation.enterWorkspace` with `source: 'field'`. Once per Assignment (ref guard).
	const enterWorkspace = useMutation(trpc.operation.enterWorkspace.mutationOptions())
	const enteredWorkspaceForAssignmentIdRef = useRef<string | null>(null)
	useEffect(() => {
		if (!assignment) return
		if (enteredWorkspaceForAssignmentIdRef.current === assignment.id) return
		enteredWorkspaceForAssignmentIdRef.current = assignment.id
		enterWorkspace.mutate({ operationId, source: 'field' })
	}, [assignment, operationId, enterWorkspace.mutate])

	// Statuses are Operation-scoped (`assetStatus.list`, read-only already exposed) —
	// same list App PC's Équipes panel picks from, kept in sync since both read the
	// same `statusId` off the Asset.
	const { data: statuses } = useQuery(trpc.assetStatus.list.queryOptions({ operationId }))
	const { statusSubmitting, submitStatusById, setStatusByCode, toasts, dismissToast } =
		useAssetStatusChange({ operationId, statuses, outbox, onPauseNow })

	// "Annuler" on this screen's own PoiDestinationSheet: MapScreen
	// already fetches this for its own canSelfAssignPoi/canCreatePoi, but
	// nothing here did before this ticket.
	const { data: myRole } = useQuery(trpc.operationMember.myRole.queryOptions({ operationId }))
	// `destination` being set already implies the caller is crew of the
	// assigned Asset (same reasoning as MapScreen's own canUnassign) — reduces
	// to the role floor alone.
	const canUnassign = myRole != null && myRole !== 'OBSERVER'

	// "Changer de Moyen" gate: same role floor as `canUnassign`
	// (never Observateur) plus the Operation's own toggle, same pattern
	// MapScreen's canCreatePoi/canSelfAssignPoi already use for their own
	// self-service doors. Neither role nor toggle bypass the other here (unlike
	// fieldPoiCreationEnabled's Admin/Éditeur bypass): the toggle gates the
	// self-service *door* itself, on for everyone or off for everyone.
	const { data: operation } = useQuery(trpc.operation.get.queryOptions({ id: operationId }))
	const canChangeAsset = canUnassign && operation?.selfServiceAssetChangeEnabled === true

	// §5.3 "Demande de rendu à un point" — a POI Assignment appearing here IS the
	// notification this jalon (grilling decision: in-app only, delivered by this
	// same polling, no push infra). Always polled, unlike `assignment.myCurrent`
	// above: a new destination can arrive at any time after startup.
	const destinationQuery = trpc.poiAssignment.myCurrent.queryOptions(
		{ operationId },
		{ refetchInterval: 15_000 },
	)
	const { data: destination } = useQuery(destinationQuery)
	const targetTrip = useTargetAssetDestination(operationId, lastReading)
	// A destination assigned from App PC lands live, the poll kept as a fallback,
	// off the merged field channel (mounted once in MainTabs.tsx).
	// No `.arrived` here: `usePoiArrivalDetection` (MainTabs) invalidates this query on it.
	useFieldRealtimeEvent((event) => {
		if (
			event.type === 'poiAssignment.created' ||
			event.type === 'poiAssignment.acknowledged' ||
			// A self-assign made from the Map tab, or an unassign from
			// either door, must also refresh this screen's own destination card.
			event.type === 'poiAssignment.unassigned'
		) {
			queryClient.invalidateQueries({ queryKey: destinationQuery.queryKey })
		}
	})
	// Everyone on the caller's own Moyen, themself included (the crew row).
	const myCrew = assignment
		? (roster ?? []).flatMap(({ assetId, userId, userName, userImage }) =>
				assetId === assignment.assetId && userId ? [{ userId, userName, userImage }] : [],
			)
		: []

	// pull-to-refresh: redéclenches every query this screen (and the
	// roster it embeds) already polls every 15s, rather than waiting out that
	// interval. `invalidateQueries` (not a manual `refetch()` per query) both
	// marks each stale AND returns a Promise resolving once the refetch for
	// each currently-active query actually completes — exactly what
	// `RefreshControl`'s own `refreshing` state needs to know when to stop
	// spinning. `TeamRoster` owns its own `useQuery` for the roster, not a
	// prop from here — invalidating its queryKey directly still refreshes it,
	// since the query cache is shared regardless of which component reads it.
	const [refreshing, setRefreshing] = useState(false)
	async function handleRefresh() {
		setRefreshing(true)
		try {
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: assignmentQuery.queryKey }),
				queryClient.invalidateQueries({ queryKey: destinationQuery.queryKey }),
				queryClient.invalidateQueries({
					queryKey: trpc.assetStatus.list.queryKey({ operationId }),
				}),
				queryClient.invalidateQueries({
					queryKey: trpc.poiAssignment.listRoutes.queryKey({ operationId }),
				}),
				queryClient.invalidateQueries({
					queryKey: trpc.assignment.listMyOrganizationRoster.queryKey({ operationId }),
				}),
			])
		} finally {
			setRefreshing(false)
		}
	}

	if (assignment === undefined || assignmentRefused) {
		return (
			<QueryLoadPlaceholder
				state={assignmentLoadState}
				onRetry={() => void queryClient.refetchQueries({ queryKey: assignmentQuery.queryKey })}
			/>
		)
	}

	// A Moyen-less "Moi" tab used to be a dead end: one line of text, no
	// way to reach the diagnostic exports that live one tab over ("Plus") — the
	// exact moment a stuck tester has something to report and no obvious way to
	// send it. AccountInfoCard/DiagnosticsSection are the same components
	// ProfileScreen renders (extracted from it), so nothing here duplicates
	// their behavior — it only makes them reachable without an assignment.
	if (!assignment) {
		return (
			<ScrollView style={styles.container} contentContainerStyle={styles.content}>
				<NoAssetMeCard /* « Choisir un moyen », or why not */ />
				<AccountInfoCard operationId={operationId} />
				<DiagnosticsSection testID="asset-empty-diagnostics" />
			</ScrollView>
		)
	}

	return (
		<>
			<ScrollView
				style={styles.container}
				contentContainerStyle={styles.content}
				refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
			>
				{/* One card: the Moyen, its crew, its status (Indisponible carries its own
				    « Reprendre », replacing the PauseBanner), « Changer de Moyen ». */}
				<AssignmentCard
					operationId={operationId}
					assignment={assignment}
					crew={myCrew}
					canChangeAsset={canChangeAsset}
					statuses={statuses}
					hasDestination={destination != null || targetTrip != null}
					rows={meRows}
					disabled={statusSubmitting}
					onSelectStatusId={(statusId) => void submitStatusById(statusId)}
					onSetStatusByCode={setStatusByCode}
				/>
				<DestinationSection
					operationId={operationId}
					destination={destination}
					lastReading={lastReading}
					outbox={outbox}
					canUnassign={canUnassign}
					onViewRoute={onViewRoute}
					onLocatePoi={onLocatePoi}
				/>
				{targetTrip && (
					<TargetAssetDestinationBanner
						trip={targetTrip}
						{...{ operationId, outbox, lastReading, canUnassign, onViewRoute }}
						onLocate={onLocatePoi}
					/>
				)}

				<TeamRoster operationId={operationId} onLocateAsset={onLocateAsset} />
				{/* "Données du cache : [âge]" now sits under the roster card
				    (discreet, 11.5px warm-400) instead of heading the whole screen. */}
				<RestoredCacheNotice variant="subtle" />
			</ScrollView>
			{/* Feedback for a status change submitted through the outbox: "en attente
			    d'envoi" when queued, or a kind-neutral refusal when the server gave up on it. */}
			<ToastHost queue={toasts} onDismiss={dismissToast} onAction={() => {}} />
		</>
	)
}

const useStyles = themedStyles((colors) => ({
	container: { flex: 1, backgroundColor: colors.background },
	content: { flexGrow: 1, padding: spacing[4], gap: spacing[5] }, // maquette 01
}))
