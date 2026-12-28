// A person's number leaves the server through the roster, her own
// account and « Mes données » only: no other procedure, Operation export, MCP tool or
// journal. The number lives in its own table, so any other reader would have to name it.
// This test fails on a new file that does, until it is reviewed and added below.
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

const ROOT = path.resolve(fileURLToPath(import.meta.url), '../../../..')
const SCANNED = [
	'apps/api/src',
	'apps/command/src',
	'apps/field/src',
	'packages/db/src',
	'packages/domain/src',
	'packages/realtime/src',
	'packages/shared/src',
]
const ALLOWED = new Set([
	'packages/db/src/schema/user-phone-number.ts', // the table
	'packages/shared/src/routers/account-phone-number.ts', // the person herself
	'packages/shared/src/routers/assignment-roster.ts', // her teammates, when allowed
	'apps/api/src/my-data/profile-phone.ts', // « Mes données »
	'apps/api/src/my-data/coverage.ts', // names the column for « Mes données »
])
const TABLE = /userPhoneNumbers|user_phone_numbers/

function sourceFiles(dir: string): string[] {
	return readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
		const relative = `${dir}/${entry.name}`
		if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : sourceFiles(relative)
		const isSource = /\.(ts|tsx|mjs|js)$/.test(entry.name)
		const isTest = /\.test\.(ts|tsx)$/.test(entry.name)
		return isSource && !isTest ? [relative] : []
	})
}

describe("readers of a person's phone number", () => {
	it('are the roster, her own account and « Mes données » only', () => {
		const readers = SCANNED.flatMap(sourceFiles).filter((file) =>
			TABLE.test(readFileSync(path.join(ROOT, file), 'utf8')),
		)
		expect(readers.sort()).toEqual([...ALLOWED].sort())
	})
})
