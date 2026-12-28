// /6 — the AsyncStorage half of `wipeLocalData` (`wipe-local-data.ts`).
// `local-wipe-storage-keys.test.ts` fails on any `..._KEY = '...'` in the source missing here.
// Three survivors, all device configuration: erasing the server profile strands a responder
// when they lost access, erasing the language or the theme protects nothing.
// Everything else, map preferences included, is wiped.
export const SURVIVING_STORAGE_KEYS = [
	'faufil-field-server-profile',
	'faufil-field-language',
	'faufil-field-theme',
] as const

export const WIPED_STORAGE_KEYS = [
	'faufil-field-query-cache',
	'faufil-field-my-tour',
	'faufil-poi-outbox',
	'faufil-field-message-draft',
	'faufil-field-sent-without-files',
	'faufil-diagnostic-log',
	'faufil.diagnosticLog.uploadWatermark',
	'faufil-field-mission-context',
	'faufil-field-solo-outing',
	'faufil-field-solo-answer',
	'faufil-field-trial-guard',
	'faufil-field-active-operation-id',
	'faufil-field-active-operation-name',
	'faufil-field-active-assignment',
	'faufil-field-sos-known',
	'faufil-field-own-sos',
	'faufil-field-last-reported-at',
	'faufil-field-device-address',
	'faufil-field-pending-join-link-id',
	'faufil-field-location-disclosure-acknowledged',
	'faufil-field-notifications-disclosure-acknowledged',
	'faufil-field-map-style',
	'faufil-field-map-show-moyen-labels',
	'faufil-field-map-show-poi-labels',
	'faufil-field-route-notice-dismissed',
	'faufil-field-debug-logging',
	'faufil-field-phone-measures',
	'faufil-field-phone-measures-last-sent',
] as const
