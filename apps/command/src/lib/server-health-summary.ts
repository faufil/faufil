import {
	type ServerLoadNow,
	type ServerLoadResource,
	findServerLoadProblems,
	loadPercents,
} from '@faufil/domain'

// A disk that fills within this many days is the first problem, even below the thresholds.
export const DISK_FULL_SOON_DAYS = 30

export type CurrentLoad = Pick<ServerLoadNow, 'cpu' | 'memory' | 'disks' | 'network'>

export interface HealthInput {
	configured: boolean
	current: CurrentLoad | null
	lastMeasuredAt: string | null
	diskDaysUntilFull: Record<string, number | null>
}

export type ServerHealthSummary =
	| { kind: 'ok'; diskDays: number | null }
	| { kind: 'load'; resource: ServerLoadResource; level: 'warn' | 'alert'; percent: number }
	| { kind: 'diskFullSoon'; diskDays: number }
	| { kind: 'stale'; since: string | null }

// The sentence at the top of Santé, judged on `current` only (the period never changes it):
// the worst resource over its threshold, else a disk that fills soon, else « Tout va bien »
// with the days left on the disk; without a recent point, since when nothing came. `null`
// when collection is not configured: the page shows its configuration message instead.
export function serverHealthSummary(data: HealthInput): ServerHealthSummary | null {
	if (!data.configured) return null
	if (!data.current) return { kind: 'stale', since: data.lastMeasuredAt }
	const [problem] = findServerLoadProblems(loadPercents(data.current))
	if (problem) return { kind: 'load', ...problem, percent: Math.round(problem.percent) }
	const days = Object.values(data.diskDaysUntilFull).filter((d): d is number => d !== null)
	const diskDays = days.length > 0 ? Math.max(0, Math.round(Math.min(...days))) : null
	if (diskDays !== null && diskDays < DISK_FULL_SOON_DAYS) return { kind: 'diskFullSoon', diskDays }
	return { kind: 'ok', diskDays }
}
