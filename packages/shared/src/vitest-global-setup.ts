import { serverConfig } from '@faufil/domain'
import type { GlobalSetupContext } from 'vitest/node'

import { createWorkerDatabases } from '@faufil/db/src/test-databases'

import { describeTestMachine } from './test-machine'
import { TEST_PROCESSES } from './vitest-processes'

// One database per vitest process, copied from a template migrated once (packages/db/src/
// test-databases.ts); `vitest-worker-database.ts` points each process at its copy before `@faufil/db` loads.
export default async function setup({ provide }: GlobalSetupContext) {
	console.info(describeTestMachine(TEST_PROCESSES))
	const databases = await createWorkerDatabases(serverConfig().databaseUrl, TEST_PROCESSES)
	provide('workerDatabaseUrls', databases.urls)
	return () => databases.drop()
}
