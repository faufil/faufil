import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Map as MapIcon, Menu, MessageSquare, Siren, User } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { StyleSheet, View } from 'react-native'
import { ChooseAssetProvider } from '../components/ChooseAssetProvider'
import { ForegroundNoticeBanner } from '../components/ForegroundNoticeBanner'
import { LeaveOperationConfirmSheet } from '../components/LeaveOperationConfirmSheet'
import { MainTabsBottomBar } from '../components/MainTabsBottomBar'
import { MapSheetHost, MapSheetPortalProvider } from '../components/MapSheetPortal'
import { mapSosOf } from '../components/MapSos'
import { MeCardRows } from '../components/MeCardRows'
import { NoAssetMapPrompt } from '../components/NoAssetPrompts'
import { OperationHeader } from '../components/OperationHeader'
import { SoloStartFab } from '../components/SoloStartFab'
import { SosOverlay } from '../components/SosOverlay'
import { Text } from '../components/Text'
import { useBackgroundDestinationRefresh } from '../hooks/useBackgroundDestinationRefresh'
import { useCriticalChannelSync } from '../hooks/useCriticalChannelSync'
import { useCurrentAssignment } from '../hooks/useCurrentAssignment'
import { useDiagnosticLogUpload } from '../hooks/useDiagnosticLogUpload'
import { useFieldOutbox } from '../hooks/useFieldOutbox'
import { FieldRealtimeProvider, useFieldRealtimeEvent } from '../hooks/useFieldRealtimeEvent'
import { useLiaisonBannerVisible, useLiaisonDurationMs, useLiaisonState } from '../hooks/useLiaison'
import { useLiveOperation } from '../hooks/useLiveOperation'
import { useMapNavigationTargets } from '../hooks/useMapNavigationTargets'
import { useMessageNotifications } from '../hooks/useMessageNotifications'
import { useMissionNotification } from '../hooks/useMissionNotification'
import { useMyTourCopy } from '../hooks/useMyTourCopy'
import { useNotificationActions } from '../hooks/useNotificationActions'
import { useOperationDeparture } from '../hooks/useOperationDeparture'
import { usePermissionDisclosureFlow } from '../hooks/usePermissionDisclosureFlow'
import { usePoiAcknowledgeOnView } from '../hooks/usePoiAcknowledgeOnView'
import { usePoiArrivalDetection } from '../hooks/usePoiArrivalDetection'
import { usePoiArrivalNotification } from '../hooks/usePoiArrivalNotification'
import { usePositionTracking } from '../hooks/usePositionTracking'
import { usePushNotifications } from '../hooks/usePushNotifications'
import { useRefreshRestoredQueries } from '../hooks/useRefreshRestoredQueries'
import { useResponderAlertNotifications } from '../hooks/useResponderAlertNotifications'
import { useResponderAlerts } from '../hooks/useResponderAlerts'
import { useSoloOuting } from '../hooks/useSoloOuting'
import { useSos } from '../hooks/useSos'
import { useSosHold } from '../hooks/useSosHold'
import { useStopTrackingWhenClosed } from '../hooks/useStopTrackingWhenClosed'
import { useTourProjection } from '../hooks/useTourProjection'
import { useTrackingMeasures } from '../hooks/useTrackingMeasures'
import { useTrialProtections } from '../hooks/useTrialProtections'
import { activeAlertCount } from '../lib/alert-view'
import { resolveHeaderSubtitle } from '../lib/header-subtitle'
import { leaveRemovedOperation } from '../lib/leave-removed-operation'
import { setLiaisonShownOnMap } from '../lib/liaison-banner-placement'
import { messagesTabBadge, totalUnreadMessages } from '../lib/messages-tab-badge'
import { activeStatusBanners } from '../lib/status-banners'
import { useTRPC } from '../lib/trpc'
import { isMoyenUnavailable } from '../lib/unavailable-banner'
import type { MainTabParamList, RootStackParamList } from '../navigation'
import { fontFamily, fontSize, useTheme } from '../theme'
import { AlertsScreen } from './AlertsScreen'
import { AssetScreen } from './AssetScreen'
import { blockingScreen } from './MainTabs.gates'
import { MapScreen } from './MapScreen'
import { MessagesTab } from './MessagesScreen.places'
import { ProfileScreen } from './ProfileScreen'

type Props = NativeStackScreenProps<RootStackParamList, 'Main'>

const Tab = createBottomTabNavigator<MainTabParamList>()

// The merged field SSE connection (and the map sheets' portal), one level out.
export function MainTabs({ route, navigation }: Props) {
	return (
		<FieldRealtimeProvider
			operationId={route.params.operationId}
			onLeftOperation={() => leaveRemovedOperation(() => navigation.replace('OperationPicker'))}
		>
			<MapSheetPortalProvider>
				<MainTabsScreen route={route} navigation={navigation} />
			</MapSheetPortalProvider>
		</FieldRealtimeProvider>
	)
}

const TABS_WITH_OWN_HEADER = new Set<string>(['Map', 'Alerts']) // Alertes draws its own

// Owns usePositionTracking (survives switching tabs) and the top bar (no Stack header).
// No permission-denied overlay: the tabs render, degraded by a banner.
function MainTabsScreen({ route, navigation }: Props) {
	const { colors } = useTheme()
	const { operationId } = route.params
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const { data: operation } = useLiveOperation(operationId)

	const liaison = useLiaisonState(true) // Always in an Operation; banner in App.tsx
	useRefreshRestoredQueries() // « Données du cache » goes once the server answers
	useMyTourCopy(operationId) // Its own Tournée, kept for a restart without network
	const { assignment, assignmentHeld, noAsset } = useCurrentAssignment(operationId)

	const { data: statuses } = useQuery(trpc.assetStatus.list.queryOptions({ operationId }))
	const showUnavailableBanner = isMoyenUnavailable(assignment, statuses)
	// explain-then-ask disclosures; tracking only starts once acknowledged.
	const disclosureFlow = usePermissionDisclosureFlow(assignmentHeld)
	const trial = useTrialProtections(operationId) // What a trial Operation adds
	// `showUnavailableBanner` is the pause gate too. CLOSED ends tracking for good.
	const operationClosed = operation?.status === 'CLOSED'
	useStopTrackingWhenClosed(operationClosed)
	const trackedOpId =
		assignmentHeld && disclosureFlow.locationAcknowledged && !operationClosed && !trial.holdTracking
			? operationId
			: null
	const tracking = usePositionTracking(trackedOpId, showUnavailableBanner, operation?.name ?? null)

	const outbox = useFieldOutbox() // Shared write queue, one drain loop
	useTourProjection(operationId, outbox.entries) // Its Tournée with the gestures in the queue
	// The SOS. Hidden once the server answered « no Moyen ».
	const sos = useSos({ operationId, outbox, resumeTrackingNow: tracking.resumeNow, noAsset })
	const sosHold = useSosHold(sos.raise)
	const { notificationsGranted } = disclosureFlow
	// The Sortie en solo, on every tab. Its motion and the phone measures.
	const solo = useSoloOuting({ operationId, outbox, noAsset, notificationsGranted })
	useTrackingMeasures(trackedOpId, showUnavailableBanner, solo, tracking.lastReading)
	const [soloStartOpen, setSoloStartOpen] = useState(false)
	// cross-tab navigation state, survives switching tabs.
	const mapNav = useMapNavigationTargets()
	// full-screen map: « Liaison perdue » goes to the banner above the tabs.
	const onMap = mapNav.activeTab === 'Map'
	const ownHeader = TABS_WITH_OWN_HEADER.has(mapNav.activeTab)
	const liaisonLostOnMap = useLiaisonBannerVisible(liaison) && onMap
	const liaisonDownForMs = useLiaisonDurationMs(liaison, onMap)
	useEffect(() => {
		setLiaisonShownOnMap(onMap)
		return () => setLiaisonShownOnMap(false)
	}, [onMap])

	// Same query as `AccountInfoCard`, a cache hit. See `resolveHeaderSubtitle`.
	const { data: myOperationRole } = useQuery(
		trpc.operationMember.myRole.queryOptions({ operationId }),
	)
	const headerSubtitle = resolveHeaderSubtitle({
		t,
		activeTab: mapNav.activeTab,
		operationRole: myOperationRole,
	})

	// The Alertes tab and its ringing; `alertEntryId`: a tapped push's.
	const responder = useResponderAlerts(operationId)
	useResponderAlertNotifications({
		alerts: responder.alerts,
		activeTab: mapNav.activeTab,
		lastReading: tracking.lastReading,
		soloOutings: responder.soloOutings,
	})
	const [alertEntryId, setAlertEntryId] = useState<string | null>(null)
	const alertCount = activeAlertCount(responder.alerts)
	// Every exit door; Back on tab 1: sheet below.
	const departure = useOperationDeparture({
		operationId,
		navigation,
		hasActiveAssignment: assignment != null,
		statuses,
		cutEmissionNow: tracking.cutEmissionNow,
		outbox,
		ensureStatusList: () =>
			queryClient.ensureQueryData(trpc.assetStatus.list.queryOptions({ operationId })),
		onAlertNotification: setAlertEntryId,
	})

	// The buttons that opened the app, done in this Operation or offered for theirs.
	useNotificationActions({
		operationId,
		navigation,
		tabNavigationRef: departure.tabNavigationRef,
		openAlert: setAlertEntryId,
		alerts: responder.alerts,
		locateAsset: mapNav.locateAsset,
		outbox,
	})

	// A cold start from a push: the jump is repeated once the server says this caller may respond.
	useEffect(() => {
		if (alertEntryId !== null && responder.canRespond) {
			departure.tabNavigationRef.current?.navigate('Alerts')
		}
	}, [alertEntryId, responder.canRespond, departure.tabNavigationRef])

	// Message notifications and the tab's unread dot, polled here for every tab.
	useMessageNotifications({ operationId, activeTab: mapNav.activeTab })
	const threadsQuery = trpc.message.threads.queryOptions(
		{ operationId },
		{ refetchInterval: 15_000 },
	)
	const { data: threads } = useQuery(threadsQuery)
	// A `message.created` is audience-checked server-side: invalidate always.
	useFieldRealtimeEvent((event) => {
		if (event.type === 'message.created') {
			queryClient.invalidateQueries({ queryKey: threadsQuery.queryKey })
		}
	})
	const messagesUnreadTotal = totalUnreadMessages(threads ?? [])
	const messagesBadge = messagesTabBadge(messagesUnreadTotal)

	// Arrival notification and proximity detection, notifying at once.
	const notifyArrival = usePoiArrivalNotification({ operationId, activeTab: mapNav.activeTab })
	const lastReading = tracking.lastReading
	useBackgroundDestinationRefresh(trackedOpId, showUnavailableBanner, lastReading)
	usePoiArrivalDetection({ operationId, lastReading, outbox, onDetected: notifyArrival })
	// auto-acknowledges the active destination on sight, replacing the old manual "J'ai vu" button.
	usePoiAcknowledgeOnView({ operationId, activeTab: mapNav.activeTab, outbox })

	// Push registration once notifications are allowed, diagnostic log upload on foreground return.
	usePushNotifications({ operationId, activeTab: mapNav.activeTab, notificationsGranted })
	useCriticalChannelSync()
	useDiagnosticLogUpload(true)

	// The mission notification, once acquisition starts.
	useMissionNotification({
		operationId:
			assignmentHeld && disclosureFlow.locationAcknowledged && tracking.permission === 'granted'
				? operationId
				: null,
		lastReading,
		lastReportedAt: tracking.lastReportedAt,
	})

	const onChooseAnother = () => navigation.replace('OperationPicker')
	const gate = blockingScreen({ disclosureFlow, trial, onChooseAnother })
	if (gate) return gate

	return (
		<ChooseAssetProvider operationId={operationId} noAsset={noAsset}>
			<View style={styles.root}>
				{!ownHeader && <OperationHeader title={operation?.name} subtitle={headerSubtitle} />}
				<Tab.Navigator
					// One status banner above the tabs, gravest first.
					tabBar={(tabBarProps) => (
						<MainTabsBottomBar
							tabBarProps={tabBarProps}
							sos={sos}
							solo={solo}
							soloStartOpen={soloStartOpen}
							onSoloStartClose={() => setSoloStartOpen(false)}
							statusKinds={activeStatusBanners({
								liaisonLost: liaisonLostOnMap,
								locationDenied: tracking.permission === 'denied',
								notificationsOff: trial.notificationsOff,
								moyenUnavailable: showUnavailableBanner,
								operationClosed,
								onMeTab: mapNav.activeTab === 'Me',
							})}
							liaisonDownForMs={liaisonDownForMs}
							onResume={departure.handleResume}
						/>
					)}
					// Focus mirrored into `mapNav.activeTab`. Back is useOperationDeparture's.
					backBehavior="none"
					screenListeners={{
						state: (e) => {
							const state = e.data.state
							const name = state.routes[state.index].name
							mapNav.onTabFocus(name)
							departure.recordTabVisit(name)
						},
					}}
					screenOptions={{
						headerShown: false,
						// Green primary bold when active, warm neutral medium otherwise, no animation.
						tabBarActiveTintColor: colors.primaryStrong,
						tabBarInactiveTintColor: colors.mutedForeground,
						tabBarLabel: ({ focused, color, children }) => (
							<Text
								style={{
									fontSize: fontSize.xs,
									fontFamily: focused ? fontFamily.bold : fontFamily.medium,
									color,
								}}
							>
								{children}
							</Text>
						),
					}}
				>
					<Tab.Screen
						name="Map"
						options={{
							title: t('field.tabs.map'),
							tabBarIcon: ({ color, size }) => <MapIcon color={color} size={size} />,
						}}
						// Leaving Map clears both located targets (no stale camera jump later).
						listeners={{ blur: mapNav.clearLocatedTargets }}
					>
						{({ navigation: tabNavigation }) => {
							departure.tabNavigationRef.current = tabNavigation
							return (
								<MapScreen
									operationId={operationId}
									lastReading={tracking.lastReading}
									isPaused={showUnavailableBanner}
									locatedAsset={mapNav.locatedAsset}
									locatedPoi={mapNav.locatedPoi}
									outbox={outbox}
									soloSlot={
										noAsset ? (
											<NoAssetMapPrompt />
										) : (
											<SoloStartFab solo={solo} onPress={() => setSoloStartOpen(true)} />
										)
									}
									sos={mapSosOf(sos, sosHold)}
								/>
							)
						}}
					</Tab.Screen>
					<Tab.Screen
						name="Me"
						options={{
							title: t('field.tabs.me'),
							tabBarIcon: ({ color, size }) => <User color={color} size={size} />,
						}}
					>
						{({ navigation: tabNavigation }) => (
							<AssetScreen
								operationId={operationId}
								lastReading={tracking.lastReading}
								onViewRoute={() => tabNavigation.navigate('Map')}
								onLocateAsset={(id, name, crewUserIds) => {
									mapNav.locateAsset({ id, name, crewUserIds })
									tabNavigation.navigate('Map')
								}}
								onLocatePoi={(poi) => {
									mapNav.locatePoi(poi)
									tabNavigation.navigate('Map')
								}}
								outbox={outbox}
								onPauseNow={tracking.cutEmissionNow}
								meRows={
									<MeCardRows
										{...{ operationId, tracking, outbox, solo, operationClosed }}
										liaisonStatus={liaison.status}
										isPaused={showUnavailableBanner}
										onStartSolo={() => setSoloStartOpen(true)}
									/>
								}
							/>
						)}
					</Tab.Screen>
					{responder.canRespond && (
						<Tab.Screen
							name="Alerts"
							options={{
								title: t('field.tabs.alerts'),
								tabBarAccessibilityLabel:
									alertCount > 0
										? t('field.tabs.alertsActive', { count: alertCount })
										: t('field.tabs.alerts'),
								tabBarBadge: alertCount > 0 ? alertCount : undefined,
								tabBarBadgeStyle: { backgroundColor: colors.dangerFill },
								tabBarIcon: ({ color, size }) => <Siren color={color} size={size} />,
							}}
						>
							{({ navigation: tabNavigation }) => (
								<AlertsScreen
									operationId={operationId}
									operationName={operation?.name}
									responder={responder}
									liaisonLost={liaison.status === 'lost'}
									me={tracking.lastReading}
									openLogEntryId={alertEntryId}
									onLogEntryOpened={() => setAlertEntryId(null)}
									focused={mapNav.activeTab === 'Alerts'}
									onLocate={(alert) => {
										mapNav.locatePoi(alert)
										tabNavigation.navigate('Map')
									}}
								/>
							)}
						</Tab.Screen>
					)}
					<Tab.Screen
						name="Messages"
						options={{
							title: t('field.tabs.messages'),
							// Green numbered badge (1 to 9, then 9+), the count is announced.
							tabBarAccessibilityLabel:
								messagesUnreadTotal > 0
									? t('field.tabs.messagesUnread', { count: messagesUnreadTotal })
									: t('field.tabs.messages'),
							tabBarBadge: messagesBadge,
							tabBarBadgeStyle: {
								backgroundColor: colors.primary,
								color: colors.primaryForeground,
							},
							tabBarIcon: ({ color, size }) => <MessageSquare color={color} size={size} />,
						}}
					>
						{() => (
							<MessagesTab
								operationId={operationId}
								outbox={outbox}
								lastReading={tracking.lastReading}
								isPaused={showUnavailableBanner}
								isShown={mapNav.activeTab === 'Messages'}
								solo={solo}
							/>
						)}
					</Tab.Screen>
					<Tab.Screen
						name="More"
						options={{
							title: t('field.tabs.more'),
							tabBarIcon: ({ color, size }) => <Menu color={color} size={size} />,
						}}
					>
						{() => (
							<ProfileScreen
								operationId={operationId}
								reportedRoute={mapNav.reportedRoute}
								onLeaveOperation={departure.handleLeaveOperation}
								onPauseNow={departure.handlePauseNow}
								pauseQueued={departure.pauseQueued}
								onResume={departure.handleResume}
								isPaused={showUnavailableBanner}
								hasAssignment={assignment != null}
								lastReading={tracking.lastReading}
								lastReportedAt={tracking.lastReportedAt}
								hasSentSinceLaunch={tracking.hasSentSinceLaunch}
								isSending={tracking.isSending}
								onSendNow={tracking.sendNow}
								// Nothing to send without permission: disabled, explained.
								locationPermissionDenied={tracking.permission === 'denied'}
								liaisonStatus={liaison.status}
								outbox={outbox}
							/>
						)}
					</Tab.Screen>
				</Tab.Navigator>
				<MapSheetHost /* The map's sheets, over the tabs left in place under them */ />
				<LeaveOperationConfirmSheet
					visible={departure.leaveConfirmOpen}
					onClose={departure.closeLeaveConfirm}
					onConfirm={departure.handleLeaveOperation}
				/>
				<ForegroundNoticeBanner onMap={onMap} onOpen={departure.openNotification} /* */ />
				{/* Last, so its veil covers the header, the map and the tab bar. */}
				<SosOverlay phase={sosHold.phase} buttonFrame={sosHold.buttonFrame} />
			</View>
		</ChooseAssetProvider>
	)
}

const styles = StyleSheet.create({
	root: { flex: 1 },
})
