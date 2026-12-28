import { z } from 'zod'

// Push-delivery device registry. These schemas mirror the
// `device_registration` table (packages/db/src/schema.ts) and the
// `device_platform` enum, kept in sync by hand — same precedent as
// `trackerKindSchema` ↔ `tracker_kind`.

// The device OS — a closed set (App Terrain ships on these two only). Mirrors the
// DB `device_platform` enum.
export const devicePlatformSchema = z.enum(['android', 'ios'])
export type DevicePlatform = z.infer<typeof devicePlatformSchema>

// The transport channel that reaches the device. An OPEN, code-level set:
// `unifiedpush` (Android → ntfy), `apns` (iOS) and `fcm` (Android, managed tier)
// today; a future `meshtastic` channel is added here as one more constant, no migration. This zod enum *is* the
// grow-by-a-constant seam the DB `channel` column's open text defers to.
export const deviceChannelSchema = z.enum(['unifiedpush', 'apns', 'fcm'])
export type DeviceChannel = z.infer<typeof deviceChannelSchema>

// `register`/`refresh` input — the device describes how to reach it. `userId` is
// never in the input: it is the authenticated caller (a device can only register
// itself). `address` is the UnifiedPush endpoint URL or the APNs token,
// opaque here and unique in the table, so a repeat launch upserts rather than
// duplicating.
export const registerDeviceInputSchema = z.object({
	platform: devicePlatformSchema,
	channel: deviceChannelSchema,
	address: z.string().min(1),
	// What the device *is*, for Supervision terrain. Optional on the input, not
	// just nullable: an App Terrain older than this ticket sends no such key at all, and
	// must keep registering for push exactly as before. A client that omits them leaves
	// whatever was last recorded untouched (see the router's upsert) — an old build must
	// not erase what a newer one already told us.
	osVersion: z.string().max(64).nullish(),
	appVersion: z.string().max(64).nullish(),
	deviceModel: z.string().max(128).nullish(),
	// Whether the OS granted this device the right to pierce silent mode
	// and sleep. Optional for the same reason as the fields above: an older build sends
	// nothing and keeps whatever was last declared (false for a first registration).
	criticalGranted: z.boolean().optional(),
})
export type RegisterDeviceInput = z.infer<typeof registerDeviceInputSchema>

// `deregister` input (logout) — only the address is needed; the row is removed for
// the calling User.
export const deregisterDeviceInputSchema = z.object({
	address: z.string().min(1),
})
export type DeregisterDeviceInput = z.infer<typeof deregisterDeviceInputSchema>

// A registered device as returned by `register`/`refresh`.
export const deviceRegistrationSchema = z.object({
	id: z.string().uuid(),
	userId: z.string(),
	platform: devicePlatformSchema,
	channel: deviceChannelSchema,
	address: z.string(),
	// Null when never reported: a device registered before this shipped, or by an
	// App Terrain too old to send it. Consumers must render that as an explicit
	// "unknown", never as a blank.
	osVersion: z.string().nullable(),
	appVersion: z.string().nullable(),
	deviceModel: z.string().nullable(),
	criticalGranted: z.boolean(),
	createdAt: z.date(),
	lastSeenAt: z.date(),
})
export type DeviceRegistration = z.infer<typeof deviceRegistrationSchema>
