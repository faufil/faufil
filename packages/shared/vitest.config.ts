import { defineConfig } from 'vitest/config'

import { TEST_PROCESSES } from './src/vitest-processes'

export default defineConfig({
	test: {
		// Each vitest process gets its own database, copied from a migrated
		// template with the TimescaleDB chunks already created (src/vitest-global-setup.ts,
		// packages/db/src/test-databases.ts). That is what lets the files run in parallel.
		// Before, every file hit the one `DATABASE_URL` database and the pool was held to
		// a single fork, because two causes broke any parallel run:
		//  - independent transactions touching the same rows (assignments, positions,
		//    points_of_interest…) deadlocked in Postgres (40P01);
		//  - `instanceAdmin.purgeAllPositionHistory` (routers/instance-admin.integration.
		//    test.ts) TRUNCATEs `positions`/`asset_positions`/`asset_position_history`
		//    for the whole instance, failing any file inserting a position meanwhile.
		// Both are confined to one process now, whose files still run one after another.
		//
		// MQTT stays shared: every process subscribes to every position topic, so it also
		// receives the other process's publishes. They name an Asset that doesn't exist in
		// its database, so `recomputeAssetPosition` finds no contributor and does nothing.
		// The occasional redelivery from the local broker (`realtime.ts`) is unrelated and
		// predates this: don't "fix" it with a longer testTimeout.
		globalSetup: ['./src/vitest-global-setup.ts'],
		setupFiles: ['./src/vitest-worker-database.ts'],
		poolOptions: {
			forks: {
				minForks: TEST_PROCESSES,
				maxForks: TEST_PROCESSES,
			},
		},
	},
})
