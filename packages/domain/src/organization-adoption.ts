import { z } from 'zod'

// The state of an Organisation in the Organisations list. The rules (`deriveOrganizationHealth`)
// live in `@faufil/shared`, which reads the database; these schemas are shared with the browser.
// Below this share of fresh Moyens, an Organisation and an Operation bar turn orange.
export const FRESH_ASSETS_HEALTHY_RATIO = 0.5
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
