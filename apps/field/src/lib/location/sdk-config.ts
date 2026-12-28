// The SDK configuration literal, moved out of transistorsoft-provider.ts so that
// `ready()` at cold start and `reset()` when a Sortie en solo starts or ends apply the very
// same object. Keeping it in one builder is what makes "outside a Sortie, the SDK runs with
// exactly today's settings" hold: there is no second copy of the defaults to drift.

import { Platform } from 'react-native'
import BackgroundGeolocation, { type Config } from 'react-native-background-geolocation'

import { fieldDebugLoggerConfig } from './debug-log'
import { HEARTBEAT_INTERVAL_SECONDS } from './heartbeat-interval'
import { serviceNotificationConfig } from './service-notification'

// A still device stops firing `onLocation`; the PC's presence dot needs a floor
// on how stale a position gets. A JS `setInterval` never fires in the background (verified on
// a device), so the SDK's native `heartbeatInterval` does it; the value is in
// heartbeat-interval.ts.

// Tightened from 20m to reduce the gap between GPS readings while
// moving (walking/scooter speed), paired with disableElasticity below so
// this value isn't silently widened again at higher speed. Picked on the
// conservative side of a consumer GPS jitter budget: a filter tighter than the
// device's own noise floor would trade "readings too sparse" for "readings
// triggered by GPS jitter". A reasoned first pass, not a device-calibrated one.
const DISTANCE_FILTER_METERS = 5

// Rejects fixes with a GPS accuracy circle wider than this (meters)
// before they ever reach `onLocation`. 50m rejects severely degraded/multipath
// fixes while still accepting normal urban GPS noise; same caveat as above.
const TRACKING_ACCURACY_THRESHOLD_METERS = 50

// Combien de temps un relevé non remonté survit dans la base SQLite native.
// Choisi, pas subi : le défaut du SDK est de 1 jour, ce qui ferait perdre définitivement
// la trace d'un équipage hors réseau plus de 24 h. 3 jours couvrent une opération d'un
// week-end entier ; au-delà, la trace est historique et non plus opérationnelle.
const SYNC_MAX_DAYS_TO_PERSIST = 3

// Plafond du nombre de relevés conservés. Le défaut du SDK est « illimité » ;
// borné ici pour que la base du téléphone ne grossisse pas sans fin sur une longue
// coupure. Au-delà du plafond le SDK écarte les plus anciens au profit des plus récents,
// ce qui est la bonne priorité pour une position.
const SYNC_MAX_RECORDS_TO_PERSIST = 20_000

// Pendant une Sortie en solo, une position fraîche part au moins chaque
// minute, même sans mouvement : le serveur ouvre la « Perte de signal » sur le silence.
export const SOLO_AWAKE_FIX_INTERVAL_MS = 60_000

// The runtime-mutable part of the config: where to POST, with which credential,
// for which Operation, whether a Pause cuts the upload and whether a
// Sortie en solo keeps the SDK awake.
export interface SdkRuntimeState {
	url: string | null
	token: string | null
	operationId: string | null
	paused: boolean
	soloAwake: boolean
	// A trial Operation: iOS shows its location mark in the status bar.
	trialIndicator: boolean
}

// The "awake" overlay, applied only while a Sortie en solo runs on this
// phone. Battery is the accepted price (André, 2026-12-23).
//
// - `disableStopDetection` keeps location services on when the phone lies still: without
//   it the SDK turns them off after `stopTimeout` (5 min) and, on Android, drops its
//   foreground service, which also cuts the network (seen in a field trace). It is set in
//   both groups the types declare (`geolocation` and `activity`); the vendor's docs do not
//   say which one v5 reads.
// - iOS: `pausesLocationUpdatesAutomatically: false` is the vendor's documented pairing,
//   otherwise iOS still pauses location after 15 minutes still. iOS has no time-based
//   interval: the provider asks for one position a minute (see `syncAwakeFixTimer` in transistorsoft-provider.ts).
// - Android: `distanceFilter: 0` hands the cadence to `locationUpdateInterval` (a
//   distance filter overrides it; the interval is a target, not a cap, so faster fixes the OS
//   hands over still go through), and `allowIdenticalLocations` stops the SDK from
//   dropping a fix identical to the last one, which is exactly what a still phone yields.
// - Activity recognition is left on: `still`/`walking` keep reaching the native log, which
//   the immobility detection reads.
function soloAwakeGeolocation(): Partial<NonNullable<Config['geolocation']>> {
	if (Platform.OS === 'ios') {
		return { disableStopDetection: true, pausesLocationUpdatesAutomatically: false }
	}
	return {
		disableStopDetection: true,
		distanceFilter: 0,
		locationUpdateInterval: SOLO_AWAKE_FIX_INTERVAL_MS,
		allowIdenticalLocations: true,
	}
}

// The whole config, without `reset` (the caller adds it for `ready()`; `reset()` implies
// it). Outside a Sortie this is byte-for-byte the literal the app shipped before Sortie en solo.
export function buildSdkConfig(state: SdkRuntimeState): Config {
	return {
		// Le service HTTP natif est désormais L'ÉMETTEUR. C'est
		// tout l'objet du chantier : la remontée ne dépend plus du thread
		// JavaScript, que l'OS gèle en arrière-plan.
		http: {
			// Coupé si l'appareil démarre alors qu'une Pause est en cours. Meilleur
			// effort, pas la garantie : voir `SyncConfig.paused`.
			autoSync: !state.paused,
			// Un POST par lot plutôt qu'un par relevé. À `distanceFilter: 5` en
			// mouvement c'est un relevé toutes les quelques secondes : sans
			// regroupement, la même avalanche de requêtes concurrentes qui a
			// déjà épuisé le pool d'OkHttp.
			batchSync: true,
			// Aligné sur le plafond du serveur (`positionReportBatchInputSchema`),
			// pour qu'un lot que le SDK juge valide ne soit jamais rejeté pour sa
			// seule taille.
			maxBatchSize: 100,
			...(state.url ? { url: state.url } : {}),
			...(state.token ? { headers: { Authorization: `Bearer ${state.token}` } } : {}),
		},
		persistence: {
			// `extras` est fusionné par le SDK dans chaque relevé et persisté avec lui :
			// c'est ainsi que l'ingestion sait à quelle Opération rattacher un
			// relevé remonté longtemps après sa capture.
			...(state.operationId ? { extras: { operationId: state.operationId } } : {}),
			maxDaysToPersist: SYNC_MAX_DAYS_TO_PERSIST,
			maxRecordsToPersist: SYNC_MAX_RECORDS_TO_PERSIST,
		},
		geolocation: {
			desiredAccuracy: BackgroundGeolocation.DesiredAccuracy.High,
			distanceFilter: DISTANCE_FILTER_METERS,
			// Without this, the SDK widens distanceFilter automatically as
			// speed increases (`elasticityMultiplier`, on by default), working
			// against DISTANCE_FILTER_METERS' own goal of a predictable cadence.
			disableElasticity: true,
			// rejects/smooths noisy GPS fixes (multipath bounces, one-off
			// jumps) before they reach `onLocation`. `Conservative` since we'd rather
			// drop a noisy fix than report a plausible-looking but wrong position.
			filter: {
				useKalman: true,
				policy: BackgroundGeolocation.LocationFilterPolicy.Conservative,
				trackingAccuracyThreshold: TRACKING_ACCURACY_THRESHOLD_METERS,
			},
			// Escalates to background location permission itself (the Android
			// 10+ two-step flow: foreground first, background as a distinct,
			// separate prompt) — the interface's requestPermission() doesn't
			// need to orchestrate that platform detail.
			locationAuthorizationRequest: 'Always',
			...(state.soloAwake ? soloAwakeGeolocation() : {}),
			...(state.trialIndicator && Platform.OS === 'ios'
				? { showsBackgroundLocationIndicator: true }
				: {}),
		},
		...(state.soloAwake ? { activity: { disableStopDetection: true } } : {}),
		app: {
			stopOnTerminate: false,
			startOnBoot: true,
			heartbeatInterval: HEARTBEAT_INTERVAL_SECONDS,
			preventSuspend: true,
			// `stopOnTerminate: false` above only guarantees the *native*
			// foreground service survives an OS kill of the JS process; without
			// this, no JS callback (headless-task.ts) runs once that process is gone.
			// Android-only (the SDK's own scope for this option).
			enableHeadless: true,
			// On our silent channel, with the useful text (service-notification.ts).
			notification: serviceNotificationConfig(),
			// Android's own two-step background-location dialog (triggered by
			// locationAuthorizationRequest: 'Always' above) — the SDK's default
			// text is a literal "[CHANGEME]" placeholder if this isn't set.
			backgroundPermissionRationale: {
				title: 'Autoriser Faufil à accéder à la position en arrière-plan ?',
				message:
					'Faufil continue de transmettre votre position au Coordinateur même lorsque l’application n’est pas au premier plan.',
				positiveAction: 'Modifier pour « Toujours autoriser »',
				negativeAction: 'Annuler',
			},
		},
		logger: fieldDebugLoggerConfig(),
	}
}
