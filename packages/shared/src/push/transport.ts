// The narrow channel the push dispatcher delivers through: each registered
// device names the channel that reaches it, and a provider implements this one interface.
import type { AlertCause, DeviceChannel, NotificationFamily } from '@faufil/domain'

// A Notification's render mode: `alert` (categorical), `silent-refresh`
// (refreshes the persistent notification), `critical` (rings through silent mode).
export type NotificationRenderMode = 'alert' | 'silent-refresh' | 'critical'

// The signal-minimal, categorical payload (GDPR): only enough to
// route and render a localized categorical message client-side — never nominative specifics
// (Asset/POI names, positions, free text), because the payload transits parties we don't
// control (Apple, the ntfy server, a future observable LoRa broadcast). The app fetches the
// real content in-app via `field.missionContext` when connected.
export interface NotificationPayload {
	code: string
	operationId: string
	// The idempotency key: the client shows at most one notification per `logEntryId`,
	// deduping a server push against the live in-app event for the same Journal entry.
	logEntryId: string
	level: string
	// Client navigation target the notification opens (e.g. the "Me" tab), not a nominative
	// destination.
	target: string
	renderMode: NotificationRenderMode
	// Picks the phone's channel, sound and badge. A category, not a name.
	family: NotificationFamily
	// One event reaching a phone through several doors (an arrival): the phone shows
	// one notification per key; APNs gets it as `apns-collapse-id`. Opaque, not nominative.
	collapseKey?: string
	// The notification this event is shown under, when it replaces an earlier one: one
	// per Alerte, one trip notification per Moyen. APNs gets it as `apns-collapse-id`. Opaque.
	displayKey?: string
	// What the phone needs to settle an Alerte or order a trip: opaque ids and categories.
	alertId?: string
	alertCause?: AlertCause
	dispatchId?: string
	// A destination given on leaving the previous point: a sound of its own.
	autoAdvance?: boolean
}

// `delivered` — accepted by the channel. `dead` — the address is gone (APNs 410, UnifiedPush
// endpoint 404/410); the dispatcher prunes the registry row. `error` — a transient failure;
// best-effort, so it is logged and dropped, never retried.
export type DeliveryResult = 'delivered' | 'dead' | 'error'

// What the registry knows of the receiving device, for a transport whose text depends
// on the installed build (APNs loc-keys).
export interface DeliveryDevice {
	appVersion: string | null
}

export interface NotificationTransport {
	readonly channel: DeviceChannel
	deliver(
		address: string,
		payload: NotificationPayload,
		device?: DeliveryDevice,
	): Promise<DeliveryResult>
}
