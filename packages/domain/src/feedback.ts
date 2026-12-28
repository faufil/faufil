import { z } from 'zod'

import { trackerKindSchema } from './tracker'

// Feedback: the platform-level tester→operator channel. These
// schemas mirror the `feedback` table (packages/db/src/schema.ts) and its enums,
// kept in sync by hand — same precedent as `devicePlatformSchema` ↔
// `device_platform`.

// The submission taxonomy. `bug` / `idea` / `other` — "suggestion" collapses into
// `idea` (same speech act), `other` is the never-abandon-the-form catch-all. A
// closed set → a DB `pgEnum`. `kind` drives one client affordance: `bug` defaults
// the diagnostic-log attachment on.
export const feedbackKindSchema = z.enum(['bug', 'idea', 'other'])
export type FeedbackKind = z.infer<typeof feedbackKindSchema>

// Triage lifecycle, deliberately minimal: the read/unread the operator
// inbox needs and no more — a richer lifecycle would rebuild GitHub, already our
// tracker. `new` on insert; an Instance Manager flips it to `archived` at triage
// (ticket 2).
export const feedbackStatusSchema = z.enum(['new', 'archived'])
export type FeedbackStatus = z.infer<typeof feedbackStatusSchema>

// Which app the submission came from — a closed set (the two Faufil apps). Mirrors
// the DB `feedback_app` enum.
export const feedbackAppSchema = z.enum(['command', 'field'])
export type FeedbackApp = z.infer<typeof feedbackAppSchema>

// The submitter's OS — `web` (App PC), `android` or `ios` (App Terrain). This is the
// "OS" axis of the structured device context: the two mobile OSs plus the web
// PC surface. `ios` joined the set when the iOS App Terrain became a first-class
// feedback surface; mirror any switch on this enum that assumed `{web, android}`.
export const feedbackPlatformSchema = z.enum(['web', 'android', 'ios'])
export type FeedbackPlatform = z.infer<typeof feedbackPlatformSchema>

// `feedback.submit` input — the client contributes the free text + the Tier-1
// auto-capture it alone knows (its build sha, the structured device context, current
// route, locale) and, when it has them, the ids of the Operation / Organization the
// tester was looking at. The server never trusts a client-sent submitter identity: the
// submitter is the authenticated caller (ctx.session), and the `…Label`s for the
// referenced Operation/Organization are resolved server-side. `diagnosticLog` is
// field-only (the command app has no diagnostic log).
//
// Note the deliberate absence of `trackerKind`: the tester's tracker kind is
// DERIVED server-side in `feedback.submit`, never sent by the client: the rule is
// that the server doesn't trust a client classification. The five structured device
// fields the client *does* contribute are `platform` (OS), `osVersion` (a clean
// number), `deviceModel`, `deviceId`, and `userAgent` (web diagnostic fallback).
export const submitFeedbackInputSchema = z.object({
	kind: feedbackKindSchema,
	body: z.string().min(1).max(10_000),
	app: feedbackAppSchema,
	platform: feedbackPlatformSchema,
	// A real build identifier (git SHA at build time), never the `0.0.0` package
	// version — both apps read a real version at runtime.
	appVersion: z.string().min(1).max(200),
	// The OS version as a clean number (`14`, `17.5`), not the old concatenated
	// `"android 34"` form. Null when the native module can't supply it.
	osVersion: z.string().max(200).nullable().optional(),
	// The hardware model, best rendered as a readable marketing name (`Pixel 9a`) on
	// Field. Null on web (no reliable hardware model) or when the native module is absent.
	deviceModel: z.string().max(200).nullable().optional(),
	// A persistent per-device identifier — the native `getUniqueId()` on Field, a
	// localStorage UUID on web — so the operator can group several reports from one
	// tester/device. Null when unavailable.
	deviceId: z.string().max(200).nullable().optional(),
	// The raw `navigator.userAgent` (web only), kept as a diagnostic fallback and
	// distinct from `deviceModel`. Null on Field. Renamed from `device`.
	userAgent: z.string().max(500).nullable().optional(),
	// The screen/pathname the tester was on at submit time. Field captures the last
	// non-Profile route; command captures window.location pathname.
	route: z.string().max(500).nullable().optional(),
	locale: z.string().max(20),
	operationId: z.string().uuid().nullable().optional(),
	organizationId: z.string().uuid().nullable().optional(),
	diagnosticLog: z.string().max(200_000).nullable().optional(),
})
export type SubmitFeedbackInput = z.infer<typeof submitFeedbackInputSchema>

// A persisted feedback row, denormalized and FK-free so it survives the deletion of
// anything it references. Read procedures (the Instance Manager
// inbox) are ticket 2 — this shape exists here so the notify seam and any future
// reader share one contract.
export const feedbackSchema = z.object({
	id: z.string().uuid(),
	kind: feedbackKindSchema,
	body: z.string(),
	status: feedbackStatusSchema,
	githubIssueNumber: z.number().int().nullable(),
	app: feedbackAppSchema,
	platform: feedbackPlatformSchema,
	// Server-derived: `user` for a Field submission, `null` for a PC one today —
	// best-effort until a real per-submitter tracker resolution exists.
	trackerKind: trackerKindSchema.nullable(),
	appVersion: z.string(),
	osVersion: z.string().nullable(),
	deviceModel: z.string().nullable(),
	deviceId: z.string().nullable(),
	userAgent: z.string().nullable(),
	route: z.string().nullable(),
	locale: z.string(),
	submitterUserId: z.string(),
	submitterLabel: z.string(),
	operationId: z.string().nullable(),
	operationLabel: z.string().nullable(),
	organizationId: z.string().nullable(),
	organizationLabel: z.string().nullable(),
	diagnosticLog: z.string().nullable(),
	createdAt: z.date(),
})
export type Feedback = z.infer<typeof feedbackSchema>
