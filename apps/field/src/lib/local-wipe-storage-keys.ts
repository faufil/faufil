// The AsyncStorage half of `wipeLocalData`; the test fails on a missing `_KEY`.
// Three survivors, device configuration: the server profile (a responder without access would
// be stranded), the language and the theme. Everything else is wiped.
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
	'faufil-field-notification-action', // A button that opened the app, not done yet
	'faufil-field-trial-guard',
	'faufil-field-active-operation-id',
	'faufil-field-active-operation-name',
	'faufil-field-active-assignment',
	'faufil-field-sos-known',
	'faufil-field-own-sos',
	'faufil-field-sent-log',
	'faufil-field-received-records', // A teammate's records, kept until deposited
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
	'faufil-field-beacon',
	'faufil-field-meshcore-trial',
	'faufil-field-meshcore-trial-log',
] as const
