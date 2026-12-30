import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

// A step that never ends fails on its own line after this, not at the test's own limit.
export const STEP_MS = 60_000

const execFileAsync = promisify(execFile)

export function runPnpm(args: string[]) {
	return execFileAsync('pnpm', args, { timeout: STEP_MS })
}

// For work with no timeout of its own, such as an Axe analysis.
export async function withinStep<T>(label: string, work: Promise<T>): Promise<T> {
	let timer: ReturnType<typeof setTimeout> | undefined
	const late = new Promise<never>((_, reject) => {
		timer = setTimeout(
			() => reject(new Error(`${label} did not end in ${STEP_MS / 1000} s`)),
			STEP_MS,
		)
	})
	try {
		return await Promise.race([work, late])
	} finally {
		clearTimeout(timer)
	}
}
