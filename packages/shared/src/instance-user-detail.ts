// The fiche of one person in the Instance administration: the read model behind
// instanceAdmin.getUser. It neither calls `requireInstanceManager` nor writes to the audit log:
// both need `ctx` and stay in the router, which is also where the fail-closed ordering (record
// found → audit written → then, and only then, served) has to live.
import {
	and,
	asc,
	authMembers,
	db,
	desc,
	deviceRegistrations,
	eq,
	operationMembers,
	operations,
	organizations,
	sql,
	users,
} from '@faufil/db'
import {
	type OrganizationRole,
	devicePlatformSchema,
	operationRoleSchema,
	operationStatusSchema,
	organizationRoleSchema,
} from '@faufil/domain'
import { z } from 'zod'

import { userOrganizationSchema } from './instance-user-organizations'
import * as views from './instance-user-views'
import { lastSessionAtByUserId } from './instance-users'
import { isLiveOrganization } from './live-organization'
import { profileImage } from './profile-image'

export const instanceUserDetailSchema = z.object({
	id: z.string(),
	name: z.string(),
	email: z.string(),
	userImage: z.string().nullable(),
	emailVerified: z.boolean(),
	createdAt: z.date(),
	lastSessionAt: z.date().nullable(),
	isInstanceManager: z.boolean(),
	isAgent: z.boolean(),
	organizations: z.array(userOrganizationSchema.extend({ role: organizationRoleSchema })),
	operations: z.array(
		z.object({
			id: z.string(),
			name: z.string(),
			status: operationStatusSchema,
			role: operationRoleSchema,
			// null once the owning Organisation is dissolved.
			owningOrganization: userOrganizationSchema.nullable(),
		}),
	),
	devices: z.array(
		z.object({
			id: z.string(),
			platform: devicePlatformSchema,
			osVersion: z.string().nullable(),
			appVersion: z.string().nullable(),
			deviceModel: z.string().nullable(),
			lastSeenAt: z.date(),
		}),
	),
})

// A single User's detail record: every Organization they belong to with the
// Organization Role held in *that* Organization (one role per
// (User, Organization) pair, never a single global one), every Operation
// they're a member of with their Operation Role, and their registered
// devices. No auth data at all (no password hash, no TOTP secret, no session
// token) — only the last session's timestamp, which names no secret.
//
// Returns `null` when the User doesn't exist — the router's cue that there is
// no record to audit either.
export async function findInstanceUserDetail(
	userId: string,
): Promise<z.infer<typeof instanceUserDetailSchema> | null> {
	const [user] = await db
		.select({
			id: users.id,
			name: users.name,
			email: users.email,
			userImage: users.image,
			emailVerified: users.emailVerified,
			createdAt: users.createdAt,
			isInstanceManager: sql<boolean>`${views.isManagerSql()}`,
			isAgent: sql<boolean>`${views.isAgentSql()}`,
		})
		.from(users)
		.where(eq(users.id, userId))
	if (!user) return null

	const [orgRows, operationRows, deviceRows, lastSessionByUser] = await Promise.all([
		db
			.select({
				id: organizations.id,
				name: organizations.name,
				tag: organizations.tag,
				logoUrl: organizations.logoUrl,
				role: authMembers.organizationRole,
			})
			.from(authMembers)
			.innerJoin(
				organizations,
				eq(organizations.betterAuthOrganizationId, authMembers.organizationId),
			)
			.where(and(eq(authMembers.userId, user.id), eq(authMembers.membershipStatus, 'ACTIVE')))
			.orderBy(asc(organizations.name), asc(organizations.id)),
		db
			.select({
				id: operations.id,
				name: operations.name,
				status: operations.status,
				role: operationMembers.role,
				owningOrganizationId: organizations.id,
				owningOrganizationName: organizations.name,
				owningOrganizationTag: organizations.tag,
				owningOrganizationLogoUrl: organizations.logoUrl,
			})
			.from(operationMembers)
			.innerJoin(operations, eq(operations.id, operationMembers.operationId))
			// leftJoin: a dissolved owning Organisation leaves the Operation on the fiche, with no
			// owner. Deletion already clears the owner; the live filter keeps an emptied row out
			// should one ever stay referenced.
			.leftJoin(
				organizations,
				and(eq(organizations.id, operations.owningOrganizationId), isLiveOrganization),
			)
			.where(eq(operationMembers.userId, user.id))
			.orderBy(asc(operations.name), asc(operations.id)),
		db
			.select({
				id: deviceRegistrations.id,
				platform: deviceRegistrations.platform,
				osVersion: deviceRegistrations.osVersion,
				appVersion: deviceRegistrations.appVersion,
				deviceModel: deviceRegistrations.deviceModel,
				lastSeenAt: deviceRegistrations.lastSeenAt,
			})
			.from(deviceRegistrations)
			.where(eq(deviceRegistrations.userId, user.id))
			.orderBy(desc(deviceRegistrations.lastSeenAt)),
		lastSessionAtByUserId([user.id]),
	])

	return {
		...user,
		userImage: profileImage(user.userImage),
		lastSessionAt: lastSessionByUser.get(user.id) ?? null,
		// authMembers.organizationRole is a plain text column (not a pg enum) —
		// same cast organization.ts's own `list` relies on.
		organizations: orgRows.map((row) => ({ ...row, role: row.role as OrganizationRole })),
		operations: operationRows.map(
			({
				owningOrganizationId,
				owningOrganizationName,
				owningOrganizationTag,
				owningOrganizationLogoUrl,
				...operation
			}) => ({
				...operation,
				owningOrganization:
					owningOrganizationId === null
						? null
						: {
								id: owningOrganizationId,
								name: owningOrganizationName ?? '',
								tag: owningOrganizationTag ?? '',
								logoUrl: owningOrganizationLogoUrl,
							},
			}),
		),
		devices: deviceRows,
	}
}
