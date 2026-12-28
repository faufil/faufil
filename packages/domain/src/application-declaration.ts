import { z } from 'zod'

import { applicationPermissionSchema } from './application'

// The Instance Manager declares the other Applications. No free
// registration, and no edit or deletion: an Application is disabled, which refuses its
// tokens from the next call and any new authorization.
export const APPLICATION_DECLARED_AUDIT_ACTION = 'application.declared'
export const APPLICATION_DISABLED_AUDIT_ACTION = 'application.disabled'
export const APPLICATION_ENABLED_AUDIT_ACTION = 'application.enabled'

// "Logiciel installé" is a public client (no secret, PKCE), "Site web" a confidential one
// with a secret shown once.
export const APPLICATION_KINDS = ['installed', 'web'] as const
export const applicationKindSchema = z.enum(APPLICATION_KINDS)
export type ApplicationKind = z.infer<typeof applicationKindSchema>

// Prefix of a website Application's secret, so a leaked one is recognizable. Not stored.
export const APPLICATION_CLIENT_SECRET_PREFIX = 'fcs_'

const LOOPBACK_HOSTS = new Set(['127.0.0.1', '[::1]', 'localhost'])

// A return address is `https://`, or `http://` to the computer itself only. No fragment
// (RFC 6749 §3.1.2).
export function isAllowedRedirectUri(value: string): boolean {
	let url: URL
	try {
		url = new URL(value)
	} catch {
		return false
	}
	if (url.hash || url.username || url.password) return false
	if (url.protocol === 'https:') return true
	return url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname)
}

export const declareApplicationInputSchema = z.object({
	name: z.string().trim().min(1).max(100),
	kind: applicationKindSchema,
	redirectUris: z
		.array(z.string().trim().max(2000).refine(isAllowedRedirectUri, 'redirectUri'))
		.min(1)
		.max(10),
	permissions: z.array(applicationPermissionSchema).min(1),
})
export type DeclareApplicationInput = z.infer<typeof declareApplicationInputSchema>

export const instanceApplicationSchema = z.object({
	clientId: z.string(),
	name: z.string(),
	kind: applicationKindSchema,
	redirectUris: z.array(z.string()),
	permissions: z.array(applicationPermissionSchema),
	disabled: z.boolean(),
	// The QGIS plugin: known to every instance, it can be disabled but never edited.
	builtIn: z.boolean(),
	createdAt: z.date().nullable(),
})
export type InstanceApplication = z.infer<typeof instanceApplicationSchema>

// The clear secret is in the declaration's response and nowhere else.
export const declaredApplicationSchema = instanceApplicationSchema.extend({
	clientSecret: z.string().nullable(),
})
export type DeclaredApplication = z.infer<typeof declaredApplicationSchema>

export const setApplicationDisabledInputSchema = z.object({
	clientId: z.string().min(1),
	disabled: z.boolean(),
})
