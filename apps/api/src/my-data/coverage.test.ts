import { userForeignKeyColumns } from '@faufil/db/src/user-columns'
import { describe, expect, it } from 'vitest'

import { MY_DATA_COVERAGE } from './coverage'

// Columns that name a person without a foreign key to `users`: the schema can't list them.
const WITHOUT_FOREIGN_KEY = ['phone_measures.user_id']
const personColumns = () => [...userForeignKeyColumns(), ...WITHOUT_FOREIGN_KEY]

// The list of what the « Mes données » zip covers follows the schema.
describe('Mes données coverage', () => {
	it('says, for every column pointing at users, where it goes or why it stays out', () => {
		const missing = personColumns().filter((column) => !(column in MY_DATA_COVERAGE))
		expect(missing).toEqual([])
	})

	it('lists no column the schema no longer has', () => {
		const columns = new Set(personColumns())
		expect(Object.keys(MY_DATA_COVERAGE).filter((column) => !columns.has(column))).toEqual([])
	})
})
