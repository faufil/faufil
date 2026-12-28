import { availableParallelism, freemem, totalmem } from 'node:os'

// How many vitest processes run this package's test files, each on its own
// database. 2 unless the machine asks for more through NAVIS_TEST_PROCESSES, which ci.yml
// sets by runner. The core count can't decide: `navis-cloud` has 16, but it also carries
// production, and tests time out at 4 there while a deploy runs.
export const DEFAULT_TEST_PROCESSES = 2

export function testProcessesFrom(value: string | undefined): number {
	const processes = Number(value)
	return Number.isInteger(processes) && processes > 0 ? processes : DEFAULT_TEST_PROCESSES
}

// One line at the start of the run, so a CI log says what the machine had when a run
// is slow or fails (cores, memory free before the databases are copied).
export function describeTestMachine(processes: number): string {
	const gib = (bytes: number) => (bytes / 1024 ** 3).toFixed(1)
	return `@faufil/shared: ${processes} vitest processes, ${availableParallelism()} logical cores, ${gib(freemem())}/${gib(totalmem())} GiB memory free`
}
