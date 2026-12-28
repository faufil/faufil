import { z } from 'zod'

// The "Adoption par Organisation" encart / Annuaire des
// Organisations. The rule engine itself (`deriveOrganizationHealth`)
// lives in `@faufil/shared` (packages/shared/src/instance-organization-adoption.ts)
// since it composes server-only DB aggregates — these are just the runtime
// schemas both that module and the frontend (search-param validation, badge
// labels) need, kept here so the browser bundle never has to pull in
// `@faufil/shared`'s db dependency for a plain enum.
export const organizationHealthSchema = z.enum(['ok', 'warn', 'bad'])
export type OrganizationHealth = z.infer<typeof organizationHealthSchema>

// One code per health rule, in rule order — see CONTEXT.md's "Santé
// d'Organisation" entry for the French labels each renders as.
export const organizationHealthStateSchema = z.enum([
	'neverUsed',
	'incompleteStart',
	'mostlySilentAssets',
	'activeInProgress',
	'dormant',
	'activeDaily',
	'activeOccasional',
])
export type OrganizationHealthState = z.infer<typeof organizationHealthStateSchema>

export const organizationAdoptionSortSchema = z.enum(['risk', 'activity', 'name', 'storage'])
export type OrganizationAdoptionSort = z.infer<typeof organizationAdoptionSortSchema>
