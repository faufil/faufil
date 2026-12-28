// The views of the instance-wide User directory (mockup admin-06) and their
// counts, split out of instance-users.ts. Each view is a SQL condition on `users`, so the
// page query and the counts share it.
import {
	type SQL,
	agents,
	and,
	count,
	db,
	eq,
	exists,
	gte,
	instanceManagers,
	not,
	sessions,
	sql,
	users,
} from '@faufil/db'
import { INACTIVE_USER_AFTER_DAYS, type InstanceUserView } from '@faufil/domain'
import { z } from 'zod'

// The directory's views (mockup admin-06). « Absents » is the « À traiter »
// signal's own rule: a verified e-mail and no session created in the
// last INACTIVE_USER_AFTER_DAYS days, so the signal's count and the view's agree.

export const isManagerSql = () =>
	exists(
		db.select({ one: sql`1` }).from(instanceManagers).where(eq(instanceManagers.userId, users.id)),
	)
export const isAgentSql = () =>
	exists(db.select({ one: sql`1` }).from(agents).where(eq(agents.userId, users.id))).mapWith(
		Boolean,
	)
function isAbsentSql(now: Date): SQL | undefined {
	const cutoff = new Date(now.getTime() - INACTIVE_USER_AFTER_DAYS * 24 * 60 * 60 * 1000)
	return and(
		eq(users.emailVerified, true),
		not(
			exists(
				db
					.select({ one: sql`1` })
					.from(sessions)
					.where(and(eq(sessions.userId, users.id), gte(sessions.createdAt, cutoff))),
			),
		),
	)
}
export function viewSql(view: InstanceUserView, now: Date): SQL | undefined {
	if (view === 'managers') return isManagerSql()
	if (view === 'agents') return isAgentSql()
	if (view === 'absent') return isAbsentSql(now)
	return undefined
}

const countWhere = (condition: SQL | undefined) =>
	sql<number>`count(*) filter (where ${condition})`.mapWith(Number)

export const instanceUserViewCountsSchema = z.object({
	all: z.number(),
	managers: z.number(),
	absent: z.number(),
	agents: z.number(),
})

export async function countInstanceUserViews(
	search: SQL | undefined,
	now: Date,
): Promise<z.infer<typeof instanceUserViewCountsSchema>> {
	const [row] = await db
		.select({
			all: count(),
			managers: countWhere(isManagerSql()),
			absent: countWhere(isAbsentSql(now)),
			agents: countWhere(isAgentSql()),
		})
		.from(users)
		.where(search)
	return {
		all: Number(row?.all ?? 0),
		managers: row?.managers ?? 0,
		absent: row?.absent ?? 0,
		agents: row?.agents ?? 0,
	}
}
