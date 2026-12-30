import { z } from 'zod'

import { reportIntervalSecondsSchema } from './connectors'
import { operationStatusSchema } from './operation'
import {
	accuracyMetersSchema,
	capturedAtSchema,
	headingDegreesSchema,
	latitudeSchema,
	longitudeSchema,
	positionReportInputSchema,
	speedMetersPerSecondSchema,
} from './position'
export * from './connectors'

// The nature of a Tracker (a non-User position source). Mirrors the DB
// `tracker_kind` enum (packages/db/src/schema.ts); kept in sync by hand, same
// precedent as `assetTypeProfileSchema` ↔ `asset_type_profile`.
export const trackerKindSchema = z.enum([
	'fake',
	'meshtastic',
	'aprs',
	'external_api',
	'organization',
	'user',
])
export type TrackerKind = z.infer<typeof trackerKindSchema>

// Provision one fake Tracker on an existing Moyen. `initialLat`/
// `initialLon` are its spawn point (stored on the Tracker for the fake-positions driver, not a
// live position). Only valid on a TRAINING Operation (enforced server-side).
export const createFakeTrackerInputSchema = z.object({
	operationId: z.string().uuid(),
	assetId: z.string().uuid(),
	label: z.string().min(1).optional(),
	initialLat: z.number(),
	initialLon: z.number(),
})
export type CreateFakeTrackerInput = z.infer<typeof createFakeTrackerInputSchema>

// Populate an exercise in one gesture: create `count` minimal Moyens, each with
// a fake Tracker, spawn points scattered uniformly within `radiusMeters` of the centre.
// `count` is capped so a single call can't create an unbounded fleet.
export const spawnFakeTrackersInputSchema = z.object({
	operationId: z.string().uuid(),
	count: z.number().int().min(1).max(50),
	centerLat: z.number(),
	centerLon: z.number(),
	radiusMeters: z.number().positive().max(50_000).default(1000),
})
export type SpawnFakeTrackersInput = z.infer<typeof spawnFakeTrackersInputSchema>

// A provisioned fake Tracker as returned by create/list/spawnFakes. Carries the
// clear `secret` — safe only because a fake Tracker exists solely on a TRAINING
// Operation behind the Admin/Editor gate (the fake-positions driver reads it to authenticate).
export const fakeTrackerSchema = z.object({
	id: z.string().uuid(),
	operationId: z.string().uuid(),
	assetId: z.string().uuid(),
	label: z.string(),
	secret: z.string(),
	spawnLat: z.number().nullable(),
	spawnLon: z.number().nullable(),
	// The last time this Tracker reported (null until its first report), so the
	// management UI can show whether the driver is actually feeding it.
	lastSeenAt: z.date().nullable(),
	createdAt: z.date(),
})
export type FakeTracker = z.infer<typeof fakeTrackerSchema>

// `tracker.report` input: a User's `position.report` payload minus `operationId`;
// Operation and Moyen are derived server-side from the authenticated Tracker, never trusted.
export const trackerReportInputSchema = positionReportInputSchema.omit({ operationId: true })
export type TrackerReportInput = z.infer<typeof trackerReportInputSchema>

// Reception mode, mirrors the DB `organization_tracker_mode` enum by hand.
// `private` = Operation's encrypted channel via an App PC serial bridge; `public` = open
// unencrypted channel via a public MQTT daemon (loud "unencrypted" UI badge).
export const organizationTrackerModeSchema = z.enum(['private', 'public'])
export type OrganizationTrackerMode = z.infer<typeof organizationTrackerModeSchema>

// A durable, Organization-scoped physical Tracker in the registry (a
// Meshtastic node today). Distinct from a `trackers` binding row: this is the hardware,
// bound to a Moyen per Operation via `trackers.organizationTrackerId`. The health fields
// are a denormalized mirror refreshed on each report (T2), null until the first one.
export const organizationTrackerSchema = z.object({
	id: z.string().uuid(),
	organizationId: z.string().uuid(),
	kind: trackerKindSchema,
	// `mode` is Meshtastic only; a Connector's device has `connectorId`.
	mode: organizationTrackerModeSchema.nullable(),
	connectorId: z.string().uuid().nullable(),
	reportIntervalSeconds: z.number().int().nullable(),
	nodeId: z.string().min(1),
	label: z.string().min(1),
	lastBatteryLevel: z.number().int().nullable(),
	lastFirmwareVersion: z.string().nullable(),
	lastSeenAt: z.date().nullable(),
	createdAt: z.date(),
})

// server-resolved display status (freshness on `lastSeenAt` + battery). The
// client receives this value, never the raw thresholds.
export const organizationTrackerStatusSchema = z.enum(['active', 'warning', 'lost', 'low_battery'])
export type OrganizationTrackerStatusValue = z.infer<typeof organizationTrackerStatusSchema>

// The registry list carries the derived status alongside the durable row (see the T7 status
// derivation in @faufil/shared's tracker-freshness).
export const organizationTrackerWithStatusSchema = organizationTrackerSchema.extend({
	status: organizationTrackerStatusSchema,
})
export type OrganizationTrackerWithStatus = z.infer<typeof organizationTrackerWithStatusSchema>
export type OrganizationTracker = z.infer<typeof organizationTrackerSchema>

// The "Mes balises" registry editor. With `connectorId`: a
// Connector's device (`external_api`), interval prefilled by its type. Without: Meshtastic,
// `mode` required (router check); `mode='public'` is the unencrypted device, flagged in the UI.
export const createOrganizationTrackerInputSchema = z.object({
	organizationId: z.string().uuid(),
	nodeId: z.string().min(1),
	mode: organizationTrackerModeSchema.optional(),
	label: z.string().min(1),
	connectorId: z.string().uuid().optional(),
	reportIntervalSeconds: reportIntervalSecondsSchema.optional(),
})
export type CreateOrganizationTrackerInput = z.infer<typeof createOrganizationTrackerInputSchema>

// Relabel/re-mode/re-node a device (re-flashed onto a new node id); uniqueness re-checked.
export const updateOrganizationTrackerInputSchema = z.object({
	id: z.string().uuid(),
	nodeId: z.string().min(1),
	mode: organizationTrackerModeSchema.optional(),
	label: z.string().min(1),
	reportIntervalSeconds: reportIntervalSecondsSchema.optional(),
})
export type UpdateOrganizationTrackerInput = z.infer<typeof updateOrganizationTrackerInputSchema>

// Bind a registry device to a Moyen for one Operation (a `trackers` row);
// `reportByNode` resolves the active binding server-side.
export const bindOrganizationTrackerInputSchema = z.object({
	organizationTrackerId: z.string().uuid(),
	operationId: z.string().uuid(),
	assetId: z.string().uuid(),
})
export type BindOrganizationTrackerInput = z.infer<typeof bindOrganizationTrackerInputSchema>

// One affectation of a device — a `trackers` binding row joined to its Operation +
// Moyen. The affectation history is these, most-recent first; a binding whose
// Operation is not CLOSED is still live.
export const organizationTrackerBindingSchema = z.object({
	trackerId: z.string().uuid(),
	organizationTrackerId: z.string().uuid(),
	operationId: z.string().uuid(),
	operationName: z.string(),
	operationStatus: operationStatusSchema,
	assetId: z.string().uuid(),
	assetName: z.string(),
	boundAt: z.date(),
	// Null while the binding is live; stamped when it's ended (unassign / op end).
	endedAt: z.date().nullable(),
})
export type OrganizationTrackerBinding = z.infer<typeof organizationTrackerBindingSchema>

// The per-Operation Meshtastic channel config (1:1 with an Operation),
// generated at the first private provisioning (T4). The PSKs are the sensitive channel
// keys, stored server-side (gated Admin/Éditeur, encrypted-at-rest) so a second poste
// can configure its receiver and decrypt. Two channels are provisioned (position +
// messages); only the position is consumed for now.
// The unified injection channel for Meshtastic sources: a report keyed
// by the hardware `nodeId` (not a per-device secret — a LoRa node is radio-mute and never
// authenticates itself). The server resolves `nodeId → organization_tracker → active
// binding` and converges on the same `positions` insert + recompute as `tracker.report`.
// `accuracy` is optional (a Meshtastic Position packet carries no GPS accuracy); the server
// substitutes a coarse default so the not-null `positions.accuracy` is satisfied.
// `firmwareVersion` refreshes the registry health mirror.
export const reportByNodeInputSchema = z.object({
	nodeId: z.string().min(1),
	lat: latitudeSchema,
	lon: longitudeSchema,
	// Bounded like `positionReportInputSchema`'s own `accuracy`, still
	// optional: a Meshtastic Position packet carries no GPS accuracy (see
	// `MESHTASTIC_DEFAULT_ACCURACY_METERS` in the router, which substitutes a
	// coarse default when this is omitted).
	accuracy: accuracyMetersSchema.optional(),
	heading: headingDegreesSchema.nullable().optional(),
	speed: speedMetersPerSecondSchema.nullable().optional(),
	batteryLevel: z.number().int().min(0).max(100).nullable().optional(),
	firmwareVersion: z.string().min(1).nullable().optional(),
	capturedAt: capturedAtSchema,
})
export type ReportByNodeInput = z.infer<typeof reportByNodeInputSchema>

// The App PC serial bridge can forward several decoded frames at once. Each report
// carries its own `nodeId` (a bridge may see more than one node on the channel). Capped so
// one call can't inject an unbounded batch.
export const reportByNodeBatchInputSchema = z.object({
	reports: z.array(reportByNodeInputSchema).min(1).max(200),
})
export type ReportByNodeBatchInput = z.infer<typeof reportByNodeBatchInputSchema>

export const operationMeshtasticChannelSchema = z.object({
	id: z.string().uuid(),
	operationId: z.string().uuid(),
	channelName: z.string().min(1),
	positionPsk: z.string().min(1),
	messagesPsk: z.string().min(1),
	createdAt: z.date(),
	updatedAt: z.date(),
})
export type OperationMeshtasticChannel = z.infer<typeof operationMeshtasticChannelSchema>
