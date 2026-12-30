// The output of instanceAdmin.getOrganization, the Organization fiche.
import {
	operationStatusSchema,
	operationTypeSchema,
	organizationHealthSchema,
	organizationHealthStateSchema,
	organizationProvisioningInviteStatusSchema,
	organizationRoleSchema,
	organizationTierSchema,
} from '@faufil/domain'
import { z } from 'zod'

export const instanceOrganizationDetailSchema = z.object({
	id: z.string(),
	name: z.string(),
	tag: z.string(),
	tier: organizationTierSchema,
	logoUrl: z.string().nullable(),
	createdAt: z.date(),
	// Same state and last activity as its row in the Organisations list.
	health: organizationHealthSchema,
	state: organizationHealthStateSchema,
	lastActivityAt: z.date().nullable(),
	// Date de suppression prévue d'une Organisation `TRIAL` clôturée.
	trialDeletionAt: z.date().nullable(),
	blockedAt: z.date().nullable(),
	members: z.array(
		z.object({
			userId: z.string(),
			name: z.string().nullable(),
			email: z.string().nullable(),
			userImage: z.string().nullable(),
			isAgent: z.boolean(), // The robot in place of a photo
			role: organizationRoleSchema,
			lastSessionAt: z.date().nullable(), // « Dernière session »
		}),
	),
	operations: z.array(
		z.object({
			id: z.string(),
			name: z.string(),
			status: operationStatusSchema,
			operationType: operationTypeSchema,
			lastActivityAt: z.date().nullable(),
			memberCount: z.number(),
			// « Moyens à jour », null when the Operation is not ACTIVE.
			totalAssets: z.number().nullable(),
			freshAssets: z.number().nullable(),
		}),
	),
	provisioningInvites: z.array(
		z.object({
			id: z.string(),
			status: organizationProvisioningInviteStatusSchema,
			createdByEmail: z.string().nullable(),
			createdByName: z.string().nullable(), // « Invitation de »
			createdByImage: z.string().nullable(),
			createdAt: z.date(),
		}),
	),
})
export type InstanceOrganizationDetail = z.infer<typeof instanceOrganizationDetailSchema>
