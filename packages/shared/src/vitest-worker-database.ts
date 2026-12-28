import { inject } from 'vitest'

declare module 'vitest' {
	export interface ProvidedContext {
		workerDatabaseUrls: string[]
	}
}

// Runs in each vitest process before the test file, hence before `@faufil/db` opens
// its pool from `DATABASE_URL`: this process gets its own database (vitest-global-setup.ts).
const urls = inject('workerDatabaseUrls')
const poolId = Number(process.env.VITEST_POOL_ID)
const url = urls[poolId - 1]
if (!url) {
	throw new Error(`No test database for VITEST_POOL_ID=${poolId} (${urls.length} prepared)`)
}
process.env.DATABASE_URL = url
