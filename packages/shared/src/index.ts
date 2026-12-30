export type { AppRouter, RouterOutputs } from './router'
export { appRouter } from './router'
export { getWebOrigin } from './web-origin'
export {
	createCallerFactory,
	middleware,
	protectedProcedure,
	publicProcedure,
	router,
} from './trpc'
export type { Context } from './trpc-context'
export { INTERNAL_SERVER_ERROR_MESSAGE } from './trpc-error-formatter' // apps/api's MCP seam.

// Server-only — the org-provisioning core reused by the self-hosted `/setup` wizard
// (setup.ts) and the cloud `provision:org` CLI; never import from a client app.
export { provisionOrganization } from './routers/organization'

// The platform audit sink, reused by apps/api's pre-auth org-invite
// accept route (org-invite.ts) to record a consumption event outside any tRPC
// context. Server-only.
export { logInstanceAuditEvent } from './instance-audit'
export type { InstanceAuditEventInput } from './instance-audit'

// The device debug-log 30-day retention purge, invoked by the
// standalone `purge:device-debug-logs` script (apps/api/scripts). Server-only.
export {
	DEVICE_DEBUG_LOG_RETENTION_DAYS,
	purgeExpiredDeviceDebugLogs,
} from './device-debug-log-retention'

// Demandes d'essai et retours supprimés à 180 jours (`purge:expired-contact-data`). Server-only.
export { purgeExpiredFeedback, purgeExpiredTrialInvites } from './contact-data-retention'

// Mesures du téléphone : la ligne jointe à une position acceptée, la purge
// à 30 jours (`purge:phone-measures`). Server-only.
export {
	PHONE_MEASURE_RETENTION_DAYS,
	purgeExpiredPhoneMeasures,
	recordPositionMeasuresInBackground,
} from './phone-measure'

// The hourly instance-wide counter snapshot, invoked by the
// standalone `capture:instance-stats-snapshot` script (apps/api/scripts). Server-only.
// `getInstanceStats` is also exported directly for `seed:e2e-instance-stats`, which
// needs today's live counters to backdate a plausible snapshot pair.
export { captureInstanceStatsSnapshot, getInstanceStats } from './instance-stats'

// The API's in-process sampler (and the e2e seed) write the "Serveur" tab's series.
export { maintainServerMetrics, recordServerMetricsPoint, serverMetricsRow } from './server-metrics'
// The Faufil block's database readings and open-subscription counter.
export {
	countPositionsReceivedSince,
	openRealtimeConnections,
	readDatabaseGauges,
} from './navis-metrics'

// The per-Organization History retention sweep, invoked by the
// standalone `sweep:operation-history-retention` script (apps/api/scripts). Server-only.
// `describeRetentionWindow` is also used by organization.ts's audit description.
export {
	DEFAULT_RETENTION_WINDOW_DAYS,
	describeRetentionWindow,
	sweepExpiredOperationHistory,
} from './history-retention'
export type { SweepOperationHistoryRetentionResult } from './history-retention'

// Server-only sweeps run by apps/api/scripts (trials, detected devices, planned end).
export { purgeStaleDetectedDevices } from './connector-detected-devices'
export { findConnectorByKey } from './connector-key' // `POST /v1/readings`, with the next line.
export { ingestConnectorReadings, resetReadingLimits } from './connector-readings'
export { sweepExpiredTrialOrganizations } from './trial-organization-retention'
export type { SweepTrialOrganizationsResult } from './trial-organization-retention'
export { sweepOperationsPastPlannedEnd } from './operation-planned-end'
// The escalation pass run by apps/api's watch loop.
export { escalateDueAlerts } from './alert-escalation'
export { evaluateSoloOutings } from './solo-outing-watch'
export type { SweepOperationsPastPlannedEndResult } from './operation-planned-end'

// Server-only — apps/command/apps/field must never import these (see realtime.ts's own
// header comment for why).
export { mqttClient, recomputeAssetPosition } from './realtime'
export { type RealtimeEvent, realtimeEventBus } from './realtime-events'
export { setBackgroundFailureReporter } from './background-task' // apps/api plugs GlitchTip in.
// The push-notification dispatcher (server-only). apps/api starts it once at
// boot to subscribe it to the in-process realtime bus.
export {
	createDefaultDispatcher,
	createNotificationDispatcher,
	startNotificationDispatcher,
} from './push/dispatcher'
export type { NotificationTransport, NotificationPayload } from './push/transport'

// The position ingestion path, shared with apps/api's REST route for the location SDK.
// `resolveReportTarget` is the authorization pass of `position.report`, one rule for both.
export { insertAndPublishPosition, insertAndPublishPositions } from './position-ingest'
export { outsideIngestWindow, wasCapturedAfterClosure } from './operation-ingest-window'
export type { OperationIngestWindow } from './operation-ingest-window'
export type { PositionReading } from './position-ingest'
export {
	resolveAssetPauseIntervals,
	resolveReportTarget,
	wasCapturedDuringPause,
} from './position-report'
export type { PauseInterval, ReportTarget } from './position-report'

// The layer import service (apps/api) writes its Journal and events here.
export { emitLayerChanged } from './realtime-events'
export { isLayerItemHiddenFromUser } from './public-link-layer-scope' // apps/api's layer file routes.
export * from './message-attachment-access' // apps/api's attachment routes. Server-only.
export * from './message-attachment-disk' // apps/api's hourly disk cleanup. Server-only.
export * from './storage-usage' // Space used by an Organisation, trial limit. Server-only.
export { logSystemEvent, writeSystemEvent } from './system-journal'
export { createRateLimiter } from './rate-limit' // apps/api's HTTP route limiters.

// The session-tombstone lookup `apps/api/src/context.ts`
// calls once Better Auth already resolved no live session, and the standalone
// `purge:session-tombstones` script (apps/api/scripts). Server-only (needs
// `@faufil/db`) — see `trpc.ts`'s own header comment for why this package's client
// entry point (`Context`, `protectedProcedure`) stays free of that dependency.
export {
	extractPresentedSessionToken,
	isRevokedSessionToken,
	purgeExpiredSessions,
	purgeExpiredSessionTombstones,
	revokeSession,
	SESSION_TOMBSTONE_PURGE_MARGIN_MS,
} from './session-revocation'

// apps/api prints the first-run setup link at startup. Server-only.
export { firstAdminSetupAvailable } from './routers/setup-availability'
export { isSetupTokenGenerated, setupLink, setupToken } from './setup-token'
