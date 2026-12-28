import { useEffect, useRef } from 'react'
import { AppState, type AppStateStatus } from 'react-native'

import { DEVICE_DEBUG_LOG_MAX_BYTES } from '@faufil/domain'

import { getAppVersionValue } from '../lib/app-version'
import { getDeviceInfo } from '../lib/device-info'
import { buildDeviceRegistrationFields } from '../lib/device-registration-payload'
import {
	formatDiagnosticLog,
	getDiagnosticLogEntriesSince,
	getLatestDiagnosticLogSeq,
} from '../lib/diagnostic-log'
import { isFieldDebugLoggingEnabled } from '../lib/field-debug'
import { getFieldDebugLog } from '../lib/location/debug-log'
import {
	advanceWatermark,
	decideUpload,
	isForegroundReturn,
	nextRememberedState,
} from '../lib/log-upload-policy'
import {
	loadUploadWatermark,
	readUploadWatermark,
	writeUploadWatermark,
} from '../lib/log-upload-watermark'
import { buildNativeLogTail, composeUploadBody } from '../lib/native-log-tail'
import { useTRPCClient } from '../lib/trpc'

// The diagnostic log goes up on its own, with nothing for the tester to do.
//
// The trigger is the return to the foreground, not a periodic background wake: the app's
// background budget is already spent entirely on position, and a competing wake for
// debugging would be a cure that worsens the disease. Coming back to the foreground is
// also when the network is most likely up, and it is the exact instant that follows the
// dark period we are trying to explain.
//
// Every rule lives in ../lib/log-upload-policy.ts (pure, tested): what counts as a return,
// the one-per-minute limit, and which entries to send. What is left here is the listener
// and the request.
export function useDiagnosticLogUpload(isAuthenticated: boolean): void {
	const trpcClient = useTRPCClient()
	// Refs, not state: nothing renders from these, and the listener must read the current
	// value without waiting for a re-render.
	const rememberedStateRef = useRef<AppStateStatus | null>(null)
	const uploadingRef = useRef(false)
	const isAuthenticatedRef = useRef(isAuthenticated)
	isAuthenticatedRef.current = isAuthenticated

	useEffect(() => {
		void loadUploadWatermark()
	}, [])
	useEffect(() => {
		// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one guarded upload, the watermark moves only once every step before it has succeeded
		async function upload() {
			// One at a time. A second return while a request is in flight must not send the
			// same window twice — the watermark only moves on success, so both would.
			if (uploadingRef.current) return
			uploadingRef.current = true
			try {
				const watermark = await loadUploadWatermark()
				const decision = decideUpload({
					isAuthenticated: isAuthenticatedRef.current,
					lastUploadedSeq: watermark.lastUploadedSeq,
					lastUploadAt: watermark.lastUploadAt,
					latestSeq: getLatestDiagnosticLogSeq(),
					now: Date.now(),
				})
				if (decision.kind !== 'upload') return

				const entries = getDiagnosticLogEntriesSince(watermark.lastUploadedSeq)
				if (entries.length === 0) return

				// Attach the native SDK log's tail to the same upload.
				// It sees what the enriched log structurally cannot: the SDK's own
				// stationary/motion decisions and native heartbeat state, which is
				// precisely what the 12/08 silences turned on. Rides the existing
				// pipeline (watermark, foreground trigger, 30-day retention, audited
				// read) rather than adding a second sending mechanism.
				//
				// Guarded and best-effort: only when the setting is on, and a native log
				// that cannot be read must never cost the enriched log its upload.
				const nativeTail = isFieldDebugLoggingEnabled()
					? await getFieldDebugLog()
							.then((raw) => buildNativeLogTail(raw, { maxBytes: DEVICE_DEBUG_LOG_MAX_BYTES }))
							.catch(() => '')
					: ''
				const logBody = composeUploadBody(
					formatDiagnosticLog(entries),
					nativeTail,
					DEVICE_DEBUG_LOG_MAX_BYTES,
				)

				const info = await getDeviceInfo().catch(() => null)
				// The existing normalisation, reused rather than re-derived: `getAppVersionValue()`
				// returns the em-dash placeholder when the native module is missing, which is
				// right for the profile screen and a lie in the database.
				const context = buildDeviceRegistrationFields(info, getAppVersionValue())

				await trpcClient.deviceDebugLog.ingest.mutate({
					// The registry's platform set is the two mobile OSs; `getDeviceInfo`
					// widens to react-native's own union. App Terrain only ever ships on
					// those two, so anything else narrows to Android rather than dropping
					// the upload over a case that cannot occur.
					platform: info?.platform === 'ios' ? 'ios' : 'android',
					// The schema requires a non-empty build identifier; an unknown one is
					// still worth uploading the log for, so it says so explicitly rather than
					// dropping the upload.
					appVersion: context.appVersion ?? 'unknown',
					osVersion: context.osVersion,
					fromSeq: decision.fromSeq,
					toSeq: decision.toSeq,
					log: logBody,
				})

				// Only on success. A failure leaves the watermark untouched, so the same
				// window is resent on the next return rather than being skipped — advancing
				// on anything else is how a gap becomes permanent.
				await writeUploadWatermark(
					advanceWatermark(readUploadWatermark(), { toSeq: decision.toSeq, at: Date.now() }),
				)
			} catch (error) {
				// Best-effort and invisible: no indicator, no error, nothing that slows the
				// return to the screen. The tester is not here to debug the debugger.
				console.warn('[diagnostic-log] upload failed', error)
			} finally {
				uploadingRef.current = false
			}
		}

		const subscription = AppState.addEventListener('change', (next) => {
			const previous = rememberedStateRef.current
			rememberedStateRef.current = nextRememberedState(previous, next)
			// Fire-and-forget: awaiting here would put the upload on the path of the
			// foreground transition, which must not be perceptibly slowed.
			if (isForegroundReturn(previous, next)) void upload()
		})
		return () => subscription.remove()
	}, [trpcClient])
}
