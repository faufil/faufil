// How many vitest processes run this package's tests (see ./test-machine.ts).
import { testProcessesFrom } from './test-machine'

export const TEST_PROCESSES = testProcessesFrom(process.env.NAVIS_TEST_PROCESSES)
