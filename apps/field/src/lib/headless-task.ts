// Invoked by react-native-background-geolocation's own headless-task
// mechanism (registerHeadlessTask, wired up in index.js, outside any React
// tree) whenever the OS restarts the JS process to deliver a `location`/
// `heartbeat` event while the app itself was terminated
// (`app.stopOnTerminate: false`, transistorsoft-provider.ts). No component
// is mounted at this point — no navigation, no TRPCProvider, no
// AuthClientProvider — so everything this needs has to come from a source
// outside React: AsyncStorage/Keychain-backed persistence, all already plain
// functions rather than hooks.
//
// This task no longer reports positions, and that is the point. The SDK's
// own native HTTP service uploads them, from native code, whether or not this JS process
// exists at all. What is left here is the one thing that genuinely needs JavaScript: the
// persistent mission/status notification, which is rendered by notifee and
// has no native equivalent.
//
// The task therefore became best-effort in the strict sense: if it never runs, positions
// still reach the server, only the notification goes stale. Before, its failure to run WAS
// the outage.
//
// One exception to "never writes the last-transmitted mark" below: the `http`
// headless event. Verified against the vendor's own Android native source
// (HeadlessTask.java, `EventName.HTTP` branch) rather than assumed from the `.d.ts` alone
// — it dispatches exactly `{status, responseText, success}`, the same shape `HttpEvent`
// already types for the foreground `onHttp` listener. This is what lets the mark advance
// even when the JS process was fully killed and the OS only spun it back up headlessly —
// the gap neither the foreground hook nor the provider's module-level listener
// (transistorsoft-provider.ts) can reach. Android-only: iOS has no headless mode, so an
// iOS device backgrounded that long stays honestly `unknown` rather than asserting
// silence (see `pendingRecordCount` in active-operation-status.ts).
import type {
	HeadlessEvent,
	HeartbeatEvent,
	HttpEvent,
	Location,
} from 'react-native-background-geolocation'

import { createI18nInstance } from '@faufil/i18n'
import { loadActiveOperationId } from './active-operation'

import { getAuthToken, loadCachedToken } from './auth-client'
import { reportDeviceEvent } from './device-event'
import { loadStoredLanguage } from './language'
import { loadLastReportedAt, persistLastReportedAt } from './last-report'
import { fieldDebugLogReading } from './location/debug-log'
import { logSoloReading } from './location/reading-trace'
import { acceptedCount, toReading } from './location/transistorsoft-provider'
import { currentMissionContext, newestReading, rememberReading } from './mission-context-refresh'
import { ensureMissionNotificationChannel } from './notifications'
import { buildMissionNotification } from './notifications/mission-notification'
import { renderTrackingNotifications } from './notifications/tracking-render'
import { phoneMeasuresClient, runPhoneMeasuresInBackground } from './phone-measures'
import { loadStoredSelection, resolveProfile } from './server-profile'
import { loadSoloOuting } from './solo-outing-store'
import { createFieldTrpcClient } from './trpc'

// Compared against the literal event names: `BackgroundGeolocation.EVENT_LOCATION`/
// `EVENT_HEARTBEAT` exist at runtime but aren't declared in this SDK's `.d.ts`.
export async function headlessTask(event: HeadlessEvent): Promise<void> {
	// Handled before the `location`/`heartbeat` gate below and returns
	// immediately: unlike those two, this doesn't need an Operation, a token or a trpc
	// round-trip, just the same acceptance check the provider's own `onHttp` listener
	// applies. See `acceptedCount`'s own comment on why a corps-not-JSON/absent counts as
	// zero rather than a guessed acceptance.
	if (event.name === 'http') {
		const httpEvent = event.params as HttpEvent
		if (httpEvent.success && acceptedCount(httpEvent.responseText) > 0) {
			await persistLastReportedAt(new Date())
		}
		return
	}

	if (event.name !== 'location' && event.name !== 'heartbeat') return

	const operationId = await loadActiveOperationId()
	if (!operationId) return

	await loadCachedToken()
	const token = getAuthToken()
	if (!token) return

	const selection = await loadStoredSelection()
	const profile = resolveProfile(selection)
	const trpcClient = createFieldTrpcClient(profile)

	const location: Location =
		event.name === 'heartbeat'
			? (event.params as HeartbeatEvent).location
			: (event.params as Location)
	const reading = toReading(location)
	rememberReading(reading)
	fieldDebugLogReading(event.name, reading)
	// The app is killed during a Sortie en solo: the line the provider would have written.
	if (await loadSoloOuting(operationId)) logSoloReading(location, event.name)

	// The Journal heartbeat line, twin of the provider's `onHeartbeat` one, for an app the
	// OS has killed. `heartbeat` only: `location` fires every few seconds while moving and
	// would bury the Journal under a row per GPS fix. Not awaited: the mission notification
	// below is this task's real job, and an OS-frozen network call must not delay it.
	if (event.name === 'heartbeat') void reportDeviceEvent('FIELD_DEVICE_HEARTBEAT', reading)
	// App killed, the phone measures start again and send. Not awaited either.
	void runPhoneMeasuresInBackground(phoneMeasuresClient(trpcClient), operationId)

	// Keep the persistent mission/status notification fresh in the
	// background: recompute the progress bar locally from every fix, and refresh
	// status/destination from the server (at most once per heartbeat interval)
	// so a PC dispatch made while the app was terminated still surfaces.
	//
	// Fully guarded: a failure here costs a stale notification, nothing more.
	try {
		const i18n = createI18nInstance(await loadStoredLanguage())
		function t(key: string, options?: Record<string, unknown>): string {
			return i18n.t(key, options)
		}
		await ensureMissionNotificationChannel(t)

		const context = await currentMissionContext(operationId, (input) =>
			trpcClient.field.missionContext.query(input),
		)
		const fix = newestReading(reading)

		// The "last transmitted" mark is only READ here, never written, on THIS
		// branch (`location`/`heartbeat`): a fix's arrival carries no information about
		// whether the native side delivered anything, and guessing would be exactly the
		// lie to avoid: a 2xx no longer means a position was kept. The one
		// branch that does know is the `http` one above, which mirrors the
		// provider's own acceptance check on an event the SDK dispatches for exactly
		// that reason.
		const view = buildMissionNotification(
			context ?? { operationName: null, assetStatus: null, destination: null },
			{ lat: fix.lat, lon: fix.lon },
			await loadLastReportedAt(operationId),
		)
		await renderTrackingNotifications(view, operationId, t, i18n.language)
	} catch (error) {
		console.warn('[headlessTask] mission notification update failed', error)
	}
}
