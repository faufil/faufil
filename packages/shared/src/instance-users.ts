// instance-wide User directory + detail record: the read models behind
// instanceAdmin.listUsers/getUser, split out of instance-admin.ts so that router stays a thin
// gate + wiring layer. Neither function here calls `requireInstanceManager` nor writes to the
// audit log: both need `ctx` and stay in the router, which is also where the fail-closed
// ordering (record found → audit written → then, and only then, served) has to live.
import {
	and,
	authMembers,
	count,
	db,
	desc,
	deviceRegistrations,
	eq,
	ilike,
	inArray,
	lt,
	max,
	operationMembers,
	operations,
	or,
	organizations,
	sessions,
	sql,
	users,
} from '@faufil/db'
import {
	type OrganizationRole,
	devicePlatformSchema,
	instanceUserViewSchema,
	operationRoleSchema,
	operationStatusSchema,
	organizationRoleSchema,
} from '@faufil/domain'
import { z } from 'zod'

import { buildNextCursor, keysetPage } from './db-helpers'
import { organizationsByUserId, userOrganizationSchema } from './instance-user-organizations'
import * as views from './instance-user-views'
import { personAccountSql } from './person-accounts'
import { profileImage } from './profile-image'

// "Dernière session" for the directory/detail record: the most recently *created* session row,
// i.e. the last time this User authenticated (not the last refresh, `sessions.updatedAt`).
// Batched by id: one grouped query for however many users are on the page, not one per row.
export async function lastSessionAtByUserId(userIds: string[]): Promise<Map<string, Date>> {
	if (userIds.length === 0) return new Map()
	const rows = await db
		.select({ userId: sessions.userId, lastSessionAt: max(sessions.createdAt) })
		.from(sessions)
		.where(inArray(sessions.userId, userIds))
		.groupBy(sessions.userId)
	return new Map(
		rows.filter((row) => row.lastSessionAt).map((row) => [row.userId, row.lastSessionAt as Date]),
	)
}

// "appartenances à des Opérations, tous statuts" for the
// "Derniers comptes" encart's "Sans Opération" state: every `operationMembers`
// row counts, whatever the Operation's own `status`. Same one-grouped-query
// shape as `lastSessionAtByUserId` above, not a query per row.
async function operationCountByUserId(userIds: string[]): Promise<Map<string, number>> {
	if (userIds.length === 0) return new Map()
	const rows = await db
		.select({ userId: operationMembers.userId, operationCount: count() })
		.from(operationMembers)
		.where(inArray(operationMembers.userId, userIds))
		.groupBy(operationMembers.userId)
	return new Map(rows.map((row) => [row.userId, Number(row.operationCount)]))
}

export const instanceUserCursorSchema = z.object({ createdAt: z.string(), id: z.string() })

export const instanceUserListInputSchema = z.object({
	q: z.string().optional(),
	view: instanceUserViewSchema.default('all'),
	limit: z.number().int().min(1).max(100).default(50),
	cursor: instanceUserCursorSchema.nullish(),
})

export const instanceUserListOutputSchema = z.object({
	rows: z.array(
		z.object({
			id: z.string(),
			name: z.string(),
			email: z.string(),
			userImage: z.string().nullable(), // Through profileImage()
			emailVerified: z.boolean(),
			createdAt: z.date(),
			lastSessionAt: z.date().nullable(),
			operationCount: z.number(),
			organizationCount: z.number(),
			organizations: z.array(userOrganizationSchema), // Only when 1 or 2
			isInstanceManager: z.boolean(),
			isAgent: z.boolean(),
		}),
	),
	nextCursor: instanceUserCursorSchema.nullable(),
	// First page only (the counts follow `q`, not the cursor): one number per view chip.
	viewCounts: views.instanceUserViewCountsSchema.nullable(),
})

// Search only, no client-side full-table load (`q` filters `name`/`email` with
// ILIKE server-side).
//
// `users.createdAt` (auth-schema.ts) is a plain `timestamp`, not `timestamptz`,
// but carries the same sub-millisecond collision risk `instanceAdmin.listAuditLog`
// already hit: the cursor travels as a raw `::text`
// value compared via `::timestamp`, never round-tripped through a JS `Date`,
// for the same reason.
export async function listInstanceUsers(
	input: z.infer<typeof instanceUserListInputSchema>,
	now: Date = new Date(),
): Promise<z.infer<typeof instanceUserListOutputSchema>> {
	const q = input.q?.trim()
	const cursor = input.cursor
	const search = and(
		personAccountSql(),
		q ? or(ilike(users.name, `%${q}%`), ilike(users.email, `%${q}%`)) : undefined,
	)

	const rows = await db
		.select({
			id: users.id,
			name: users.name,
			email: users.email,
			userImage: users.image,
			emailVerified: users.emailVerified,
			createdAt: users.createdAt,
			createdAtCursor: sql<string>`${users.createdAt}::text`,
			isInstanceManager: sql<boolean>`${views.isManagerSql()}`,
			isAgent: sql<boolean>`${views.isAgentSql()}`,
		})
		.from(users)
		.where(
			and(
				search,
				views.viewSql(input.view, now),
				cursor
					? keysetPage(
							sql`${users.createdAt} < ${cursor.createdAt}::timestamp`,
							sql`${users.createdAt} = ${cursor.createdAt}::timestamp`,
							lt(users.id, cursor.id),
						)
					: undefined,
			),
		)
		.orderBy(desc(users.createdAt), desc(users.id))
		.limit(input.limit)

	const userIds = rows.map((row) => row.id)
	const [lastSessionByUser, operationCountByUser, organizationsByUser, viewCounts] =
		await Promise.all([
			lastSessionAtByUserId(userIds),
			operationCountByUserId(userIds),
			organizationsByUserId(userIds),
			cursor ? null : views.countInstanceUserViews(search, now),
		])

	return {
		rows: rows.map(({ createdAtCursor: _drop, ...row }) => ({
			...row,
			userImage: profileImage(row.userImage),
			lastSessionAt: lastSessionByUser.get(row.id) ?? null,
			operationCount: operationCountByUser.get(row.id) ?? 0,
			organizationCount: organizationsByUser.get(row.id)?.count ?? 0,
			organizations: organizationsByUser.get(row.id)?.shown ?? [],
		})),
		viewCounts,
		nextCursor: buildNextCursor(rows, input.limit, (last) => ({
			createdAt: last.createdAtCursor,
			id: last.id,
		})),
	}
}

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
	organizations: z.array(
		z.object({ id: z.string(), name: z.string(), tag: z.string(), role: organizationRoleSchema }),
	),
	operations: z.array(
		z.object({
			id: z.string(),
			name: z.string(),
			status: operationStatusSchema,
			role: operationRoleSchema,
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
				role: authMembers.organizationRole,
			})
			.from(authMembers)
			.innerJoin(
				organizations,
				eq(organizations.betterAuthOrganizationId, authMembers.organizationId),
			)
			.where(and(eq(authMembers.userId, user.id), eq(authMembers.membershipStatus, 'ACTIVE'))),
		db
			.select({
				id: operations.id,
				name: operations.name,
				status: operations.status,
				role: operationMembers.role,
			})
			.from(operationMembers)
			.innerJoin(operations, eq(operations.id, operationMembers.operationId))
			.where(eq(operationMembers.userId, user.id)),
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
		operations: operationRows,
		devices: deviceRows,
	}
}
