import { useQuery } from '@tanstack/react-query'
import { CircleHelp, Flag, MessageCircle, ShieldAlert, Stethoscope } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Linking, ScrollView, TouchableOpacity } from 'react-native'
import { Text } from '../components/Text'

import { AccountAndDataSheet } from '../components/AccountAndDataSheet'
import { AccountInfoCard } from '../components/AccountInfoCard'
import { BottomSheet } from '../components/BottomSheet'
import { CriticalAlertsCard } from '../components/CriticalAlertsCard'
import { DeleteAccountSheet } from '../components/DeleteAccountSheet'
import { DiagnosticsSection } from '../components/DiagnosticsSection'
import { DisplaySettingsCard } from '../components/DisplaySettingsCard'
import { FeedbackSection } from '../components/FeedbackSection'
import { SessionCard } from '../components/SessionCard'
import { SettingsRow } from '../components/SettingsRow'
import { Divider, TitledCard } from '../components/TitledCard'
import { ToastHost } from '../components/ToastHost'
import { TransmissionDetailSheet } from '../components/TransmissionDetailSheet'
import { TransmissionStatusRow } from '../components/TransmissionStatusRow'
import { WipeLocalDataSheet } from '../components/WipeLocalDataSheet'
import { HelpBrowser } from '../components/help/HelpBrowser'
import { useAppStateActive } from '../hooks/useAppStateActive'
import type { FieldOutboxApi, SubmitOutcome } from '../hooks/useFieldOutbox'
import { useFieldSession } from '../hooks/useFieldSession'
import { usePauseNowToast } from '../hooks/usePauseNowToast'
import { useSignOut } from '../hooks/useSignOut'
import { useTrialStatus } from '../hooks/useTrialProtections'
import { openAbuseReport } from '../lib/abuse-report'
import { getAppVersionValue } from '../lib/app-version'
import type { LiaisonStatus } from '../lib/liaison'
import type { LocationReading } from '../lib/location/types'
import {
	type NotificationPermissionStatus,
	getNotificationPermissionStatus,
} from '../lib/notifications'
import { resolveTransmissionBadge } from '../lib/transmission-badge'
import { useTRPC } from '../lib/trpc'
import { fontFamily, fontSize, radius, spacing, themedStyles } from '../theme'

interface Props {
	operationId: string
	// The last non-Profile tab (MainTabs), the feedback's reported screen.
	reportedRoute: string
	// « Quitter l'Opération », owned by MainTabs (stack navigation, persisted
	// active operation). Awaited by LeaveOperationConfirmSheet; never rejects.
	onLeaveOperation: () => Promise<void>
	// "Mettre le suivi en pause" (pause-now.ts), owned by
	// MainTabs. Returns the queued write's outcome (null if nothing was submitted),
	// told in a toast as « Moi » tells it.
	onPauseNow: () => Promise<SubmitOutcome> | null
	// The pause waits in the outbox: the row says so until the server has it.
	pauseQueued: boolean
	// "Reprendre le suivi", the same write as StatusHeroCard's (MainTabs).
	onResume: () => void
	// Whether the Moyen is already `unavailable` — swaps "Mettre le suivi en pause" for
	// "Reprendre le suivi" in the Session card.
	isPaused: boolean
	// Whether the caller holds a Moyen at all (otherwise the pause has nothing to act on).
	hasAssignment: boolean
	// The "Transmission de position" card's own data, the same props
	// AssetScreen's "Moi" tab already receives from MainTabs' `tracking`/`liaison`.
	lastReading: LocationReading | null
	lastReportedAt: Date | null
	hasSentSinceLaunch: boolean // `lastReportedAt` alone may only be read back
	isSending: boolean
	onSendNow: () => void
	// Disables "Envoyer ma position maintenant" with an explanation,
	// rather than letting it fail against a provider that never started acquiring.
	locationPermissionDenied: boolean
	liaisonStatus: LiaisonStatus
	outbox: FieldOutboxApi
}

// No password/2FA management here: that stays on the App PC. The photo is changed here.
export function ProfileScreen({
	operationId,
	reportedRoute,
	onLeaveOperation,
	onPauseNow,
	pauseQueued,
	onResume,
	isPaused,
	hasAssignment,
	lastReading,
	lastReportedAt,
	hasSentSinceLaunch,
	isSending,
	onSendNow,
	locationPermissionDenied,
	liaisonStatus,
	outbox,
}: Props) {
	const styles = useStyles()
	const { t } = useTranslation()
	// Logout that first deregisters this device from the push registry.
	const signOut = useSignOut()
	const trpc = useTRPC()
	const { session } = useFieldSession()
	// Same query as AccountInfoCard: FeedbackSection needs the owning Organization id too.
	const { data: memberships } = useQuery(trpc.operationMember.listMine.queryOptions())
	const membership = memberships?.find((item) => item.operation.id === operationId)
	const owningOrganizationId = membership?.operation.owningOrganizationId
	const trial = useTrialStatus(operationId).status?.trial === true // Offline too

	const displayName = session?.user.name || session?.user.email || ''

	const [helpOpen, setHelpOpen] = useState(false)
	const [transmissionOpen, setTransmissionOpen] = useState(false)
	const [diagnosticsOpen, setDiagnosticsOpen] = useState(false)
	const [feedbackOpen, setFeedbackOpen] = useState(false)
	const [accountDataOpen, setAccountDataOpen] = useState(false)
	const [wipeLocalDataOpen, setWipeLocalDataOpen] = useState(false)
	const [deleteAccountOpen, setDeleteAccountOpen] = useState(false)
	// Offline, the pause changed nothing here: same toast as « Moi » now.
	const pause = usePauseNowToast(onPauseNow)

	// Pause, known send, send since launch, Liaison.
	const transmissionBadge = resolveTransmissionBadge({
		isPaused,
		hasKnownSend: lastReportedAt != null,
		hasSentSinceLaunch,
		liaisonStatus,
	})

	// The degraded-state surface the ticket asks for: when notifications are
	// denied at the system level, this tab says so and offers the settings shortcut,
	// the same "explain + open settings" model LocationPermissionBanner uses for
	// position. Re-read whenever the app returns to the foreground,
	// since fixing it means leaving for the system settings screen and coming back.
	const appActive = useAppStateActive()
	const [notificationsStatus, setNotificationsStatus] =
		useState<NotificationPermissionStatus | null>(null)
	useEffect(() => {
		if (!appActive) return
		void getNotificationPermissionStatus().then(setNotificationsStatus)
	}, [appActive])

	if (helpOpen) return <HelpBrowser origin="more" onClose={() => setHelpOpen(false)} />
	return (
		<>
			{/* `handled`: a sheet's Modal is still a React child of this ScrollView, which
			    otherwise took the first tap on « Envoyer » to close the keyboard. */}
			<ScrollView
				style={styles.container}
				contentContainerStyle={styles.content}
				keyboardShouldPersistTaps="handled"
			>
				{/* "Compte": the identity row, then Organisation/Rôle/Serveur/Langue. */}
				<AccountInfoCard
					operationId={operationId}
					identity={{
						name: displayName,
						email: session?.user.email ?? '',
						imageUrl: session?.user.image ?? null,
					}}
				/>

				{/* "Transmission de position": one row that opens the detail sheet. */}
				<TitledCard title={t('field.profile.transmissionSectionTitle')} compact>
					<TransmissionStatusRow
						state={transmissionBadge}
						onPress={() => setTransmissionOpen(true)}
					/>
				</TitledCard>
				<TransmissionDetailSheet
					visible={transmissionOpen}
					onClose={() => setTransmissionOpen(false)}
					operationId={operationId}
					lastReading={lastReading}
					lastReportedAt={lastReportedAt}
					isSending={isSending}
					isPaused={isPaused}
					onSendNow={onSendNow}
					locationPermissionDenied={locationPermissionDenied}
					outbox={outbox}
				/>

				{/* "Session": every exit/return door in one card. */}
				<SessionCard
					hasAssignment={hasAssignment}
					isPaused={isPaused}
					pauseQueued={pauseQueued}
					onPauseNow={pause.pauseNow}
					onResume={onResume}
					onLeaveOperation={onLeaveOperation}
					onSignOut={signOut}
				/>

				{/* Deliberately outside the "Aide et maintenance" card below: a
			    permission blocking a real capability (a PC message never reaching this
			    device) is high-value information, not the low-value technical detail
			    that the collapsed diagnostics group holds. */}
				{notificationsStatus === 'denied' ? (
					<TitledCard title={t('field.profile.notificationsSectionTitle')}>
						<Text style={styles.hint}>{t('field.profile.notificationsDeniedHint')}</Text>
						<TouchableOpacity
							style={styles.secondaryButton}
							onPress={() => void Linking.openSettings()}
							accessibilityRole="button"
							accessibilityLabel={t('field.profile.notificationsOpenSettings')}
						>
							<Text style={styles.secondaryButtonText}>
								{t('field.profile.notificationsOpenSettings')}
							</Text>
						</TouchableOpacity>
					</TitledCard>
				) : null}

				{/* Can urgent Messages and Alertes ring through silent mode? */}
				<CriticalAlertsCard />
				{/* « Affichage »: the theme. */}
				<DisplaySettingsCard />

				{/* "Aide et maintenance": each entry opens its own sheet; wipe and delete
			    share one red "Compte et données" entry. */}
				<TitledCard title={t('field.profile.helpSectionTitle')}>
					{/* The embedded help, opened in place: the tabs stay. */}
					<SettingsRow
						icon={CircleHelp}
						title={t('field.profile.helpRowTitle')}
						tone="primary"
						onPress={() => setHelpOpen(true)}
					/>
					<Divider />
					<SettingsRow
						icon={Stethoscope}
						title={t('field.profile.diagnosticsSectionTitle')}
						tone="primary"
						onPress={() => setDiagnosticsOpen(true)}
						testID="profile-diagnostics-row"
					/>
					<Divider />
					<SettingsRow
						icon={MessageCircle}
						title={t('field.profile.feedbackRowTitle')}
						tone="primary"
						onPress={() => setFeedbackOpen(true)}
					/>
					<Divider />
					{trial ? (
						<>
							<SettingsRow
								icon={Flag}
								title={t('field.joinInvitation.reportAbuse.label')}
								tone="primary"
								onPress={() => openAbuseReport(t, operationId)}
							/>
							<Divider />
						</>
					) : null}
					<SettingsRow
						icon={ShieldAlert}
						title={t('field.profile.accountAndDataRowTitle')}
						tone="danger"
						onPress={() => setAccountDataOpen(true)}
					/>
				</TitledCard>

				{/* No nested ScrollView: it loses BottomSheet's pan on Android. */}
				<BottomSheet visible={diagnosticsOpen} onClose={() => setDiagnosticsOpen(false)}>
					<DiagnosticsSection
						testID="profile-diagnostics"
						defaultExpanded
						lastReading={lastReading}
						lastReportedAt={lastReportedAt}
					/>
				</BottomSheet>

				<BottomSheet visible={feedbackOpen} onClose={() => setFeedbackOpen(false)}>
					<FeedbackSection
						operationId={operationId}
						organizationId={owningOrganizationId}
						reportedRoute={reportedRoute}
					/>
				</BottomSheet>

				<AccountAndDataSheet
					visible={accountDataOpen}
					onClose={() => setAccountDataOpen(false)}
					onOpenWipeLocalData={() => setWipeLocalDataOpen(true)}
					onOpenDeleteAccount={() => setDeleteAccountOpen(true)}
				/>

				<WipeLocalDataSheet
					visible={wipeLocalDataOpen}
					onClose={() => setWipeLocalDataOpen(false)}
					// The wipe entry performs the exact same sequence an ordinary sign-out
					// does (useSignOut.ts now drains the outbox and wipes local data as part of
					// signing out); this sheet owns only the confirmation, not a second wipe path.
					onConfirm={signOut}
				/>

				<DeleteAccountSheet
					visible={deleteAccountOpen}
					onClose={() => setDeleteAccountOpen(false)}
					// The account is gone server-side; signing out is what drops the app back
					// to the login screen (RootNavigator swaps stacks off the session).
					onDeleted={() => {
						setDeleteAccountOpen(false)
						void signOut()
					}}
				/>

				{/* Discreet, centered footer. "Appareil synchronisé" was left out:
			    it would need a new read of outbox/Liaison state at exactly this spot, and
			    the ticket allows falling back to the version alone when that honesty
			    costs more than this ticket covers. */}
				<Text style={styles.footer}>{getAppVersionValue()}</Text>
			</ScrollView>
			<ToastHost queue={pause.toasts} onDismiss={pause.dismissToast} onAction={() => {}} />
		</>
	)
}

const useStyles = themedStyles((colors) => ({
	// The ScrollView itself; `content` sizes to the children so the whole
	// page is reachable. The old plain View with `flex: 1` +
	// `justifyContent: 'space-between'` clipped everything past the viewport (the
	// bottom cards were unreachable) and spread the cards unevenly to fill height.
	container: {
		flex: 1,
		backgroundColor: colors.background,
	},
	content: {
		padding: spacing[6],
		// Even vertical rhythm between the header and each titled section.
		gap: spacing[6],
		// Clear the bottom tab bar so the last action isn't hidden under it.
		paddingBottom: spacing[10],
	},
	// The notifications-denied hint, DiagnosticsSection's hint style.
	hint: { fontSize: fontSize.xs, color: colors.mutedForeground },
	secondaryButton: {
		borderWidth: 1,
		borderColor: colors.border,
		borderRadius: radius.md,
		paddingVertical: spacing[3],
		paddingHorizontal: spacing[4],
		alignItems: 'center',
	},
	secondaryButtonText: {
		color: colors.foreground,
		fontSize: fontSize.sm,
		fontFamily: fontFamily.medium,
	},
	footer: {
		textAlign: 'center',
		fontSize: fontSize.xs,
		color: colors.mutedForeground,
	},
}))
