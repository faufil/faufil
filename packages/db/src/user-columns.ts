import { PgTable, getTableConfig } from 'drizzle-orm/pg-core'

import { users } from './auth-schema'
import * as schema from './schema'

// Every column of the schema that points at `users`, as `table.column`. Read
// from the Drizzle schema, so a new foreign key shows up here without anyone listing it.
export function userForeignKeyColumns(): string[] {
	const found = new Set<string>()
	for (const value of Object.values(schema)) {
		if (!(value instanceof PgTable)) continue
		const config = getTableConfig(value)
		for (const key of config.foreignKeys) {
			const reference = key.reference()
			if (reference.foreignTable !== users) continue
			for (const column of reference.columns) found.add(`${config.name}.${column.name}`)
		}
	}
	return [...found].sort()
}
