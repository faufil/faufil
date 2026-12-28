import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Platform, Share, Switch, TouchableOpacity, View } from 'react-native'

import { useAppStateActive } from '../hooks/useAppStateActive'
import { getAppVersionValue } from '../lib/app-version'
import { shouldOfferBatteryOptimizationExemption } from '../lib/battery-optimization'
import { exportDiagnosticLog, logDiagnosticEvent } from '../lib/diagnostic-log'
import {
	isFieldDebugLoggingEnabled,
	loadStoredFieldDebugLogging,
	persistFieldDebugLogging,
	setFieldDebugLoggingEnabled,
} from '../lib/field-debug'
import { formatLocaleDateTime } from '../lib/format-locale-date'
import { locationProvider } from '../lib/location'
import { describeSdkState, sdkStateMessageKey } from '../lib/location-sdk-state'
import { getFieldDebugLog } from '../lib/location/debug-log'
import type {
	BatteryOptimizationStatus,
	LocationReading,
	LocationSdkState,
} from '../lib/location/types'
import { loadUploadWatermark } from '../lib/log-upload-watermark'
import { useServerProfile } from '../lib/server-profile'
import { fontFamily, fontSize, radius, spacing, themedStyles } from '../theme'
import { CollapsibleSection } from './CollapsibleSection'
import { InfoRow } from './InfoRow'
import { PhoneMeasuresCard } from './PhoneMeasuresCard'
import { PushDiagnosticsCard } from './PushDiagnosticsCard'
import { ServerPickerModal } from './ServerPickerModal'
import { Text } from './Text'
import { Divider, TitledCard } from './TitledCard'

interface HealthResponse {
	status: string
	sha: string
	builtAt: string
}

interface Props {
	testID?: string
	// Opened in ProfileScreen's own sheet, already a disclosure: no second collapse.
	defaultExpanded?: boolean
	// The « Maintenant » rows of PhoneMeasuresCard, from MainTabs' tracking.
	lastReading?: LocationReading | null
	lastReportedAt?: Date | null
}

// Fixed rather than a picker: the same 2h as App PC's trail window
// (map-preferences.ts's DEFAULT_TRAIL_WINDOW_MINUTES).
const DIAGNOSTIC_LOG_EXPORT_WINDOW_HOURS = 2

// The undiscoverable version-tap gesture's own tuning: 7 taps mirrors
// Android's well-known "tap the build number to unlock developer options" convention,
// within a 2s window so an idle re-tap minutes later doesn't half-count toward it.
const VERSION_TAP_UNLOCK_COUNT = 7
const VERSION_TAP_RESET_MS = 2000

// Build identifiers (app/API version) are long, opaque strings
// (a git SHA + an ISO timestamp). A platform monospace face makes them read
// as machine data rather than prose and keeps them legible when they wrap
// onto a second line in the stacked row below. No theme mono token exists
// (the app ships a single sans typeface), so this resolves per-platform.
const monoFontFamily = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' })

// One horizontal label ↔ value line, stacked (label above, value on
// its own full-width line) so a long build identifier never collides with
// its label the way InfoRow's side-by-side layout would.
function BuildInfoRow({ label, value }: { label: string; value: string }) {
	const styles = useStyles()
	return (
		<View style={styles.buildRow}>
			<Text style={styles.rowLabel}>{label}</Text>
			<Text style={styles.buildValue}>{value}</Text>
		</View>
	)
}

// Extracted from ProfileScreen so a tester stuck without an Asset
// assignment (AssetScreen's empty state, which has no camera/mission of its
// own to fall back on) can still export logs and see the SDK's own state,
// rather than having to think to switch to the "More" tab first — exactly
// the moment they have something to report and nowhere obvious to send it
// from. Entirely self-contained (no props beyond an optional testID): none of
// this state ever depended on the caller's own screen, only on the device.
export function DiagnosticsSection({ testID, defaultExpanded, ...measures }: Props) {
	const styles = useStyles()
	const { t, i18n } = useTranslation()

	// support-facing build identifiers, not domain data: fetched directly from
	// apps/api's /health rather than through a dedicated tRPC procedure (deliberate,
	// same rationale as apps/command's profile page). `profile.apiUrl` is whichever
	// server this session is actually configured against, same source as
	// ProfileScreen's own account card.
	const appVersionValue = getAppVersionValue()
	const { profile } = useServerProfile()
	const { data: health } = useQuery({
		queryKey: ['health', profile.apiUrl],
		queryFn: async (): Promise<HealthResponse> => {
			const res = await fetch(`${profile.apiUrl}/health`)
			return res.json()
		},
	})
	const apiVersionValue = health ? `${health.sha} (${health.builtAt})` : '—'

	// Field diagnostic logging toggle/export, off by default. Loaded
	// once on mount to reflect whatever App.tsx already applied at startup
	// (field-debug.ts); toggling here updates both the persisted value and the
	// in-memory flag the rest of the app reads live.
	// Seeded from the live in-memory flag rather than `false`: the setting
	// is now on by default, so starting the switch at `false` would show every tester the
	// wrong state for the moment before the stored value loads.
	const [debugLogging, setDebugLogging] = useState(isFieldDebugLoggingEnabled)
	// Read through the provider interface, never by importing the SDK here: the
	// foreground-only provider must stay substitutable and simply reports "unsupported".
	const locationDiagnostics = locationProvider.diagnostics
	const locationDiagnosticsSupported = locationDiagnostics !== undefined
	const [sdkState, setSdkState] = useState<LocationSdkState | null>(null)
	const [forcedMoving, setForcedMoving] = useState(false)
	const sdkStateLabel = describeSdkState(sdkState, { supported: locationDiagnosticsSupported })

	useEffect(() => {
		if (!locationDiagnostics) return
		let cancelled = false
		void locationDiagnostics.readState().then((state) => {
			if (!cancelled) setSdkState(state)
		})
		// Refreshed on the SDK's own transition event rather than polled.
		const unsubscribe = locationDiagnostics.onStateChange((state) => setSdkState(state))
		return () => {
			cancelled = true
			unsubscribe()
		}
	}, [locationDiagnostics])

	// Android's per-app battery optimization exemption, offered as a last resort.
	// Read through the provider interface for the same reason as `diagnostics` above: the
	// screen must never import the SDK itself, and a provider without this surface (the
	// foreground-only fallback, and iOS, which has no equivalent) simply offers nothing.
	const batteryOptimization = locationProvider.batteryOptimization
	const [batteryStatus, setBatteryStatus] = useState<BatteryOptimizationStatus | null>(null)
	// Re-read when the app comes back to the foreground: the action's whole flow leaves for
	// the system settings screen, so the answer to "is it exempted now" only changes while
	// this screen is backgrounded. Without this the card would still be offering an
	// exemption the tester just granted.
	const appActive = useAppStateActive()

	useEffect(() => {
		if (!batteryOptimization || !appActive) return
		let cancelled = false
		void batteryOptimization
			.readStatus()
			.then((status) => {
				if (!cancelled) setBatteryStatus(status)
			})
			.catch((error: unknown) => {
				console.warn('[DiagnosticsSection] battery optimization status read failed', error)
			})
		return () => {
			cancelled = true
		}
	}, [batteryOptimization, appActive])

	const [batteryExemptionFailed, setBatteryExemptionFailed] = useState(false)
	const offerBatteryExemption = shouldOfferBatteryOptimizationExemption(batteryStatus)

	async function handleIgnoreBatteryOptimizations() {
		if (!batteryOptimization) return
		setBatteryExemptionFailed(false)
		try {
			// Recorded before leaving: whether a tester was ever sent to this
			// screen is exactly the kind of thing a background-silence investigation needs
			// afterwards, and the app is about to be backgrounded by the redirect. English
			// like every other diagnostic-log entry — it is a technical log, not UI copy.
			logDiagnosticEvent('info', 'battery optimization settings screen requested')
			await batteryOptimization.openSettings()
		} catch (error) {
			console.warn('[DiagnosticsSection] battery optimization redirect failed', error)
			setBatteryExemptionFailed(true)
		}
	}

	async function handleToggleForcedMoving(next: boolean) {
		if (!locationDiagnostics) return
		setForcedMoving(next)
		try {
			setSdkState(await locationDiagnostics.setForcedMoving(next))
		} catch (error) {
			console.warn('[DiagnosticsSection] changePace failed', error)
			// Put the switch back where the SDK actually is rather than leaving it
			// claiming a state the SDK never entered.
			setForcedMoving(!next)
		}
	}
	const [isExportingLogs, setIsExportingLogs] = useState(false)
	const [exportLogsFailed, setExportLogsFailed] = useState(false)

	// General diagnostic log export, always available (unlike the
	// opt-in toggle above): errors/network failures are captured
	// unconditionally, so this needs no prior setup from the tester.
	const [isExportingDiagnosticLog, setIsExportingDiagnosticLog] = useState(false)
	const [exportDiagnosticLogFailed, setExportDiagnosticLogFailed] = useState(false)
	// Read once on mount rather than subscribed: this screen is opened deliberately,
	// and an upload happening while it is on screen is not worth a live binding.
	const [lastLogUploadAt, setLastLogUploadAt] = useState<number | null>(null)
	useEffect(() => {
		void loadUploadWatermark().then((watermark) => setLastLogUploadAt(watermark.lastUploadAt))
	}, [])

	useEffect(() => {
		void loadStoredFieldDebugLogging().then(setDebugLogging)
	}, [])

	function handleToggleDebugLogging(value: boolean) {
		setDebugLogging(value)
		setFieldDebugLoggingEnabled(value)
		void persistFieldDebugLogging(value)
	}

	async function handleExportLogs() {
		setIsExportingLogs(true)
		setExportLogsFailed(false)
		try {
			const log = await getFieldDebugLog()
			await Share.share({ message: log })
		} catch (error) {
			console.warn('[DiagnosticsSection] export logs error', error)
			setExportLogsFailed(true)
		} finally {
			setIsExportingLogs(false)
		}
	}

	async function handleExportDiagnosticLog() {
		setIsExportingDiagnosticLog(true)
		setExportDiagnosticLogFailed(false)
		try {
			const log = await exportDiagnosticLog(DIAGNOSTIC_LOG_EXPORT_WINDOW_HOURS)
			await Share.share({ message: log })
		} catch (error) {
			console.warn('[DiagnosticsSection] export diagnostic log error', error)
			setExportDiagnosticLogFailed(true)
		} finally {
			setIsExportingDiagnosticLog(false)
		}
	}

	// The tester-build escape hatch to the server picker (hidden on
	// LoginScreen itself, see its own comment): the familiar "tap the build number N
	// times" mobile convention, so it isn't stumbled onto by accident while staying
	// reachable for an operator who knows to look for it — for the off-grid/local-box
	// case, which has no other route once LoginScreen's own pill is gone.
	const [serverPickerVisible, setServerPickerVisible] = useState(false)
	const versionTapCountRef = useRef(0)
	const versionTapResetTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

	useEffect(
		() => () => {
			if (versionTapResetTimer.current) clearTimeout(versionTapResetTimer.current)
		},
		[],
	)

	function handleVersionTap() {
		versionTapCountRef.current += 1
		if (versionTapResetTimer.current) clearTimeout(versionTapResetTimer.current)
		if (versionTapCountRef.current >= VERSION_TAP_UNLOCK_COUNT) {
			versionTapCountRef.current = 0
			setServerPickerVisible(true)
			return
		}
		versionTapResetTimer.current = setTimeout(() => {
			versionTapCountRef.current = 0
		}, VERSION_TAP_RESET_MS)
	}

	return (
		<>
			<CollapsibleSection
				title={t('field.profile.diagnosticsSectionTitle')}
				testID={testID}
				defaultExpanded={defaultExpanded}
			>
				<PhoneMeasuresCard {...measures} />
				{/* The position pipeline, made exercisable on a desk: on emulator and
				    simulator the SDK never leaves *stationary* (no accelerometer). Nothing
				    here runs unless touched: `changePace` is never called on startup. */}
				<TitledCard title={t('field.profile.locationSdkTitle')}>
					<InfoRow label={t('field.profile.forceMoving')}>
						<Switch
							testID="force-moving-switch"
							value={forcedMoving}
							disabled={!locationDiagnosticsSupported}
							onValueChange={handleToggleForcedMoving}
						/>
					</InfoRow>
					<Text style={styles.hint}>{t('field.profile.locationSdkHint')}</Text>
					{/* The most useful half: it distinguishes "the SDK is stopped" from
					    "it runs but believes itself still". */}
					<InfoRow
						label={t('field.profile.sdkStateEnabled')}
						value={t(sdkStateMessageKey(sdkStateLabel))}
						testID="location-sdk-state"
					/>
				</TitledCard>

				<PushDiagnosticsCard />

				<TitledCard title={t('field.profile.debugSectionTitle')}>
					<InfoRow label={t('field.profile.debugLogging')}>
						<Switch
							testID="field-debug-logging-switch"
							value={debugLogging}
							onValueChange={handleToggleDebugLogging}
						/>
					</InfoRow>
					<Text style={styles.hint}>{t('field.profile.debugLoggingHint')}</Text>
					<TouchableOpacity
						style={styles.secondaryButton}
						disabled={isExportingLogs}
						onPress={() => void handleExportLogs()}
					>
						<Text style={styles.secondaryButtonText}>{t('field.profile.exportLogs')}</Text>
					</TouchableOpacity>
					{exportLogsFailed ? (
						<Text style={styles.errorText}>{t('field.profile.exportLogsError')}</Text>
					) : null}
				</TitledCard>
				{/* The Android battery optimization exemption, offered only when it can
				    still change anything (not already exempted, screen exists on this device,
				    never shown before — see lib/battery-optimization.ts). The vendor is
				    explicit that this should be a last resort and that it costs real battery,
				    so the trade-off is spelled out here *before* the button rather than the
				    button standing alone: pressing it is the explicit confirmation, and it
				    leaves straight for the system screen. */}
				{offerBatteryExemption ? (
					<TitledCard title={t('field.profile.batteryOptimizationSectionTitle')}>
						<Text style={styles.hint} testID="battery-optimization-explanation">
							{t('field.profile.batteryOptimizationHint')}
						</Text>
						<TouchableOpacity
							style={styles.secondaryButton}
							testID="battery-optimization-button"
							accessibilityRole="button"
							accessibilityLabel={t('field.profile.batteryOptimizationAction')}
							onPress={() => void handleIgnoreBatteryOptimizations()}
						>
							<Text style={styles.secondaryButtonText}>
								{t('field.profile.batteryOptimizationAction')}
							</Text>
						</TouchableOpacity>
						{batteryExemptionFailed ? (
							<Text style={styles.errorText}>{t('field.profile.batteryOptimizationError')}</Text>
						) : null}
					</TitledCard>
				) : null}

				<TitledCard title={t('field.profile.diagnosticLogSectionTitle')}>
					<Text style={styles.hint}>{t('field.profile.diagnosticLogHint')}</Text>
					{/* When the log last went up on its own. Without it a missing
					    upload is undebuggable remotely, which is exactly the problem the
					    automatic upload exists to solve. */}
					<InfoRow
						label={t('field.profile.lastLogUpload')}
						value={
							lastLogUploadAt
								? formatLocaleDateTime(i18n.language, new Date(lastLogUploadAt))
								: t('field.profile.lastLogUploadNever')
						}
						testID="last-log-upload"
					/>
					<TouchableOpacity
						style={styles.secondaryButton}
						disabled={isExportingDiagnosticLog}
						onPress={() => void handleExportDiagnosticLog()}
					>
						<Text style={styles.secondaryButtonText}>{t('field.profile.exportDiagnosticLog')}</Text>
					</TouchableOpacity>
					{exportDiagnosticLogFailed ? (
						<Text style={styles.errorText}>{t('field.profile.exportDiagnosticLogError')}</Text>
					) : null}
				</TitledCard>

				<TitledCard title={t('field.profile.versionsSectionTitle')}>
					{/* The undiscoverable route to the server picker in a tester
					    build (LoginScreen's own pill is dev-only, see its comment): tap
					    this row VERSION_TAP_UNLOCK_COUNT times. No visual affordance —
					    that's the point — so this wraps the existing row rather than
					    changing how it looks. */}
					<TouchableOpacity
						onPress={handleVersionTap}
						accessibilityRole="button"
						accessibilityLabel={t('field.profile.appVersion')}
					>
						<BuildInfoRow label={t('field.profile.appVersion')} value={appVersionValue} />
					</TouchableOpacity>
					<Divider />
					<BuildInfoRow label={t('field.profile.apiVersion')} value={apiVersionValue} />
				</TitledCard>
			</CollapsibleSection>

			<ServerPickerModal
				visible={serverPickerVisible}
				onClose={() => setServerPickerVisible(false)}
			/>
		</>
	)
}

const useStyles = themedStyles((colors) => ({
	rowLabel: { fontSize: fontSize.sm, color: colors.mutedForeground, flexShrink: 0 },
	buildRow: { gap: spacing[1] },
	buildValue: {
		fontSize: fontSize.sm,
		fontFamily: monoFontFamily,
		color: colors.foreground,
	},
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
	errorText: { fontSize: fontSize.xs, color: colors.dangerText },
}))
