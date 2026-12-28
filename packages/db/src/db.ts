import { serverConfig } from '@faufil/domain'
import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'

import * as schema from './schema'

export const pool = new Pool({
	connectionString: serverConfig().databaseUrl,
})

export const db = drizzle(pool, { schema })
