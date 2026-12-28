import { agents, db, eq, exists, logEntries, sql } from '@faufil/db'

// (mockup admin-10) — whether a Journal entry's author is an Agent, so the
// Actions list puts the Agent badge before the name. False for an anonymized entry.
export const authorIsAgentSql = () =>
	exists(
		db.select({ one: sql`1` }).from(agents).where(eq(agents.userId, logEntries.authorId)),
	).mapWith(Boolean)
