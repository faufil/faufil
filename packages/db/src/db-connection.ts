import { type NodePgDatabase, drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'

import { db, pool } from './db'
import * as schema from './schema'

// A drizzle client and its pool, for code that may run against a database other than the
// one `DATABASE_URL` names (the per-process test template).
export interface DbConnection {
	db: NodePgDatabase<typeof schema>
	pool: Pool
}

export const mainConnection: DbConnection = { db, pool }

export function connect(connectionString: string): DbConnection {
	const connectionPool = new Pool({ connectionString })
	return { db: drizzle(connectionPool, { schema }), pool: connectionPool }
}
