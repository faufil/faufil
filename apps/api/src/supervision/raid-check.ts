// `navis-raid`: is every software mirror (mdadm) of the server
// complete? Read off `/proc/mdstat`, which is not namespaced by the kernel, so an
// ordinary container reads the host's arrays with no mount and no extra privilege
// (to be confirmed on the production server).
//
// Only an `ok` message ever reaches the push URL (uptime-push.ts withholds `alert`),
// and it stays neutral: a count, never an array or disk name. Names only appear in an
// `alert` message, which goes to the Job log alone.

import { readFileSync } from 'node:fs'

import type { HeartbeatResult } from './heartbeat-checks'

export const MDSTAT_PATH = '/proc/mdstat'

// A rebuild, a resync or a reshape means the mirror does not hold two full copies yet.
// `check` and `repair` read a complete mirror and are not a problem on their own.
const INCOMPLETE_SYNC = /\b(recovery|resync|reshape)\s*=/
const MEMBER_STATUS = /\[(\d+)\/(\d+)\]\s+\[([U_]+)\]/
const ARRAY_HEADER = /^(md\S*)\s*:\s*(.*)$/

interface MdArray {
	name: string
	header: string
	body: string[]
}

function parseArrays(mdstat: string): MdArray[] {
	const arrays: MdArray[] = []
	for (const line of mdstat.split('\n')) {
		const header = ARRAY_HEADER.exec(line)
		if (header) {
			arrays.push({ name: header[1] ?? '', header: header[2] ?? '', body: [] })
		} else if (/^\s/.test(line) && line.trim() !== '') {
			arrays.at(-1)?.body.push(line.trim())
		}
	}
	return arrays
}

// The reason an array is not complete, or null when it is.
function arrayProblem({ header, body }: MdArray): string | null {
	if (!header.startsWith('active')) return 'inactive'
	if (/\(F\)/.test(header)) return 'failed disk'
	const text = body.join('\n')
	const sync = INCOMPLETE_SYNC.exec(text)
	if (sync) return sync[1] ?? 'sync'
	const members = MEMBER_STATUS.exec(text)
	if (members && (members[1] !== members[2] || members[3]?.includes('_'))) {
		return `degraded ${members[0]}`
	}
	return null
}

export function checkRaid({ mdstat }: { mdstat: string | null }): HeartbeatResult {
	if (mdstat === null) {
		return { status: 'alert', message: `raid: ${MDSTAT_PATH} missing or unreadable` }
	}
	const arrays = parseArrays(mdstat)
	if (arrays.length === 0) {
		return { status: 'alert', message: `raid: no array listed in ${MDSTAT_PATH}` }
	}
	const problems = arrays.flatMap((array) => {
		const problem = arrayProblem(array)
		return problem === null ? [] : [`${array.name} ${problem}`]
	})
	if (problems.length > 0) {
		return { status: 'alert', message: `raid: ${problems.join(', ')}` }
	}
	return { status: 'ok', message: `raid: ${arrays.length} array(s) healthy` }
}

// Null when the file is absent (no software RAID, or not Linux) or unreadable.
export function readMdstat(readImpl: typeof readFileSync = readFileSync): string | null {
	try {
		return readImpl(MDSTAT_PATH, 'utf-8')
	} catch {
		return null
	}
}
