// Provider-agnostic — the emission cadence (distance filter, heartbeat,
// motion-detection...) lives inside the LocationProvider (src/lib/location/index.ts),
// not here.
//
// This hook no longer sends anything. Delivery is the provider's own
// native HTTP service, which uploads from native code and is therefore immune to the JS
// thread being frozen in the background — the failure this whole chantier exists to fix.
// What is left here is the wiring the native side cannot do for itself:
// permission, the config it must hold (URL, token, Operation, Pause), and the two pieces
// of UI state (`lastReading`, `lastReportedAt`).

import { useCallback, useEffect, useRef, useState } from 'react'

import { persistActiveOperationId, persistActiveOperationName } from '../lib/active-operation'
import { logDiagnosticEvent } from '../lib/diagnostic-log'
import { locationProvider } from '../lib/location'
import type { LocationReading } from '../lib/location/types'
import { useServerProfile } from '../lib/server-profile'
import { useAppStateActive } from './useAppStateActive'
import { useFieldSession } from './useFieldSession'
import { useLastReport } from './useLastReport'

// Must match the path apps/api mounts, and the one
// `transistorsoft-provider.ts` seeds at cold start.
const POSITION_SYNC_PATH = '/api/v1/position'

export type LocationPermissionState = 'checking' | 'granted' | 'denied'

// `operationId: null` means "no active assignment yet" (MainTabs calls this
// hook unconditionally — React hooks can't be called conditionally — and
// passes null until assignment.myCurrent resolves). Permission simply stays
// 'checking' forever in that case, which is harmless: nothing reads it as a
// signal to block anything until an Asset is actually assigned.
// `operationName` is optional — passed by MainTabs once the Operation query resolves —
// and persisted alongside `operationId` below purely so the OperationPicker can
// name the phone's tracked Operation offline; tracking itself never reads it back.
export function usePositionTracking(
	operationId: string | null,
	isPaused = false,
	operationName: string | null = null,
) {
	// The two inputs the native uploader's config tracks, alongside
	// `operationId`. Read here rather than inside the effect so the effect can depend on
	// their values. `useFieldSession()` rather than the raw auth client: a cached
	// session is exactly as good as a live one for this — a stale-but-cached bearer
	// token is what the native uploader already retries against.
	const { session: sessionData } = useFieldSession()
	const sessionToken = sessionData?.session?.token ?? null
	const { profile } = useServerProfile()

	const [permission, setPermission] = useState<LocationPermissionState>('checking')
	// Debug-only state (grilling: reworked later) — the last reading the
	// provider handed us, surfaced on AssetScreen's debug card.
	const [lastReading, setLastReading] = useState<LocationReading | null>(null)
	// Covers the in-flight `getCurrentLocation()` round-trip, and nothing else.
	// It used to also cover the send that followed; there is no send here any more, and
	// keeping the old name would have made the button claim to track an upload it cannot
	// see. The manual button reports "fetching a fix", which is what it actually does —
	// whether that fix then reaches the server is what `lastReportedAt` is for.
	const [isFetchingLocation, setIsFetchingLocation] = useState(false)
	// A ref (alongside the `isFetchingLocation` state) so sendNow can guard against
	// a second call landing before the first render reflecting it has committed —
	// state updates aren't synchronous, this check is.
	const isFetchingLocationRef = useRef(false)
	// Read by the foreground auto-send below without making it re-subscribe on
	// every toggle. The Pause gate on emission itself now lives in the native config
	// (`updateSyncConfig`), not in a JS callback the OS can freeze.
	const isPausedRef = useRef(isPaused)
	useEffect(() => {
		isPausedRef.current = isPaused
	}, [isPaused])
	// Read once here so both the foreground auto-send effect below and
	// the passive permission re-check effect above it can key off the same value.
	const isAppActive = useAppStateActive()

	// Persisted so a headless task invocation (no React tree, no
	// navigation route params to read `operationId` from) can still find which
	// Operation it is tracking. Also what `transistorsoft-provider.ts` re-reads to seed
	// `persistence.extras` at cold start.
	//
	// Only ever WRITES a value here, never clears one: `operationId`
	// goes null for reasons that have nothing to do with tracking actually ending (the
	// Assignment query hasn't answered yet, offline it may never answer at all) as well as
	// for the one that does. Confusing the two used to erase the very record the
	// "Reprendre" card depends on, on its first real use. Clearing is now the exclusive job
	// of `stopPositionTracking`, called only on an established fact (sign-out,
	// leave-operation, confirmed assignment loss) — see its own header comment.
	useEffect(() => {
		if (!operationId) return
		void persistActiveOperationId(operationId)
		// Written in the same effect so the id and name can never drift out of
		// sync (see active-operation.ts).
		void persistActiveOperationName(operationName)
	}, [operationId, operationName])

	// Keep the native uploader's config current. `ensureReady()` seeds
	// these from persisted storage at every cold start; this covers what changes while
	// the app runs: the session token on sign-out/sign-in, `operationId` on reassignment,
	// and `paused` on a Pause.
	//
	// Cutting `autoSync` while paused is a BEST-EFFORT optimisation (battery,
	// network), not the guarantee. It only applies while the JS thread runs, which is
	// exactly what cannot be relied on. The guarantee that a Pause records and broadcasts
	// nothing is the server's, not this client's.
	//
	// `autoSync` stopped being the mechanism a Pause actually
	// relies on: `pauseAcquisition()`/`resumeAcquisition()` below stop and restart native
	// acquisition itself, real capture as well as the upload half. This effect is
	// the general-purpose path — it's what reacts to a Pause set from elsewhere (a PC
	// dispatch, another device) once `isPaused` (derived from `assignment.myCurrent`)
	// catches up; `cutEmissionNow` below remains the immediate, offline-safe one for a
	// Pause this device requests itself.
	useEffect(() => {
		if (!operationId || !sessionToken) return
		void locationProvider.updateSyncConfig({
			url: `${profile.apiUrl}${POSITION_SYNC_PATH}`,
			token: sessionToken,
			operationId,
			paused: isPaused,
		})
		if (isPaused) {
			locationProvider.pauseAcquisition()
		} else {
			void locationProvider.resumeAcquisition()
		}
	}, [operationId, sessionToken, profile.apiUrl, isPaused])

	// A Pause declared offline
	// cuts *immediately*, not once the queued `asset.setMyStatus` write reaches the
	// server. Reacting to the `isPaused` prop alone (the effect above) cannot do this:
	// that prop is derived from `assignment.myCurrent`, a server-confirmed query that will
	// not answer differently until the write actually lands. This is a direct, one-shot
	// call — the caller (the status drawer, at the moment "Indisponible" is requested)
	// fires it once, alongside enqueueing, as the offline rule says ("appliqué
	// immédiatement, en plus de la mise en file"). `pauseAcquisition()` is itself a plain
	// local native call, no network — the same reasoning once applied to `autoSync`
	// now applies to a real `stop()`. It never demands a resume counterpart here: leaving
	// a Pause always goes through the effect above, once the server confirms it — see
	// AssetScreen's own resume flow.
	const cutEmissionNow = useCallback(() => {
		if (!operationId || !sessionToken) return
		void locationProvider.updateSyncConfig({
			url: `${profile.apiUrl}${POSITION_SYNC_PATH}`,
			token: sessionToken,
			operationId,
			paused: true,
		})
		locationProvider.pauseAcquisition()
	}, [operationId, sessionToken, profile.apiUrl])

	// The counterpart of `cutEmissionNow`, for a SOS: it ends the Pause
	// on the phone at the moment of the trigger, offline included, without waiting for the
	// server's answer (which will flip `isPaused` later — this is not that path). A plain
	// local native call, like the cut: relaunch the SDK, and let the native uploader send
	// again. The server still drops positions until it has itself ended the Pause (the SOS
	// reaching it does exactly that), so nothing is trusted to the client.
	const resumeNow = useCallback(() => {
		if (!operationId || !sessionToken) return
		void locationProvider.updateSyncConfig({
			url: `${profile.apiUrl}${POSITION_SYNC_PATH}`,
			token: sessionToken,
			operationId,
			paused: false,
		})
		void locationProvider.resumeAcquisition()
	}, [operationId, sessionToken, profile.apiUrl])

	// « Dernier envoi » and whether a send went out since launch.
	const { lastReportedAt, hasSentSinceLaunch } = useLastReport(operationId)

	useEffect(() => {
		if (!operationId) return
		let cancelled = false
		void locationProvider.requestPermission().then((result) => {
			if (!cancelled) {
				// A notable lifecycle breadcrumb for the general diagnostic
				// log: GPS permission state is a common root cause behind "no
				// position received" reports, worth having in the exported log
				// even without the tester having enabled the verbose logging.
				logDiagnosticEvent('info', `location permission: ${result}`)
				setPermission(result)
			}
		})
		return () => {
			cancelled = true
		}
	}, [operationId])

	// The only re-check that runs after the initial
	// `requestPermission()` above: a PASSIVE read (`getPermissionState`, never the
	// OS-prompting `requestPermission`) on genuine background→foreground transitions.
	// A user who denies (or has Location Services off) is shown a persistent banner
	// inviting them to Settings (MainTabs); this is what notices they came back
	// without making them restart the app or re-answering a dialog. `wasActiveRef`
	// starts at the current `isAppActive` value specifically so a cold start already
	// in the foreground doesn't count as "returning" — that case is already covered
	// by the effect above.
	const wasActiveRef = useRef(isAppActive)
	useEffect(() => {
		const cameToForeground = isAppActive && !wasActiveRef.current
		wasActiveRef.current = isAppActive
		if (!cameToForeground || !operationId) return
		let cancelled = false
		void locationProvider.getPermissionState().then((result) => {
			if (cancelled) return
			logDiagnosticEvent('info', `location permission (foreground re-check): ${result}`)
			setPermission(result)
		})
		return () => {
			cancelled = true
		}
	}, [isAppActive, operationId])

	useEffect(() => {
		if (!operationId || permission !== 'granted') return

		logDiagnosticEvent('info', 'location tracking started')
		// The callback is now purely local: it feeds the map marker and the debug
		// card. The same fix is uploaded by the native side independently of this
		// subscription existing, which is the whole point — a frozen or absent JS thread
		// no longer stops delivery. No Pause gate here either: emission is gated in the
		// native config, and a paused crew still wants its own position on its own map.
		const detach = locationProvider.start((reading) => {
			setLastReading(reading)
		})

		// Detach the JS subscriptions, do NOT stop the provider. This cleanup
		// runs for reasons that have nothing to do with the user ending their shift:
		// a dependency change, and — the bug this fixes — Android destroying the
		// Activity when the app is swiped from the recents list, which unmounts the
		// whole React tree (`onHostDestroy`). Calling `stop()` here killed the native
		// SDK outright, so the foreground service went away and a real field trace lost
		// 14 minutes with no reading captured and no log line to explain it.
		return () => {
			logDiagnosticEvent('info', 'location listeners detached (native tracking continues)')
			detach()
		}
	}, [permission, operationId])

	// Requests a genuinely fresh GPS fix from the provider, bypassing its
	// streaming/motion/heartbeat policy. Backs the manual "send my position" button and
	// the foreground auto-send below.
	//
	// It no longer sends: a fresh fix is persisted by the SDK like any other and
	// picked up by the same native uploader. The button's effect is "capture now", and
	// the upload follows on the native side's own schedule (immediately, with
	// `autoSync`).
	const sendNow = useCallback(() => {
		if (!operationId || isFetchingLocationRef.current) return
		isFetchingLocationRef.current = true
		setIsFetchingLocation(true)
		locationProvider
			.getCurrentLocation()
			.then((reading) => {
				setLastReading(reading)
			})
			.catch((error: unknown) => {
				console.warn('[usePositionTracking] getCurrentLocation error', error)
			})
			.finally(() => {
				isFetchingLocationRef.current = false
				setIsFetchingLocation(false)
			})
	}, [operationId])

	// Push a fresh fix the moment the app is (or becomes) `active`, instead
	// of making the user wait for the next natural onLocation/heartbeat or tap the
	// manual button. Keyed on `[isActive, sendNow]`, this fires on every
	// background→foreground transition AND covers first launch with an already-active
	// Assignment two ways: `useAppStateActive()` returns `true` at mount when the app
	// is already active, and if the Assignment (hence `operationId`) only resolves
	// after mount, `sendNow`'s identity changes and re-runs the effect — so the very
	// first fix still goes out without waiting. Pause-gated like before: no point
	// spending a GPS fix on a crew whose position the server will drop anyway.
	useEffect(() => {
		if (!isAppActive || isPausedRef.current) return
		sendNow()
	}, [isAppActive, sendNow])

	return {
		permission,
		lastReading,
		lastReportedAt,
		hasSentSinceLaunch,
		isSending: isFetchingLocation,
		sendNow,
		cutEmissionNow,
		resumeNow,
	}
}
