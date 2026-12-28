import {
	type LoadPoint,
	type ServerLoadResource,
	findServerLoadProblems,
	readServerLoad,
} from '@faufil/domain'

// (mockup admin-11) — a disk that fills within this many days at the current rate is the
// Santé page's first problem, even below the usage thresholds of server-load.ts.
export const DISK_FULL_SOON_DAYS = 30

export interface HealthInput {
	configured: boolean
	networkCapacityMbps: number | null
	points: (Omit<LoadPoint, 'capturedAt' | 'disks'> & {
		at: string
		disks: LoadPoint['disks']
	})[]
	diskDaysUntilFull: Record<string, number | null>
}

export type ServerHealthSummary =
	| { kind: 'ok'; diskDays: number | null }
	| { kind: 'load'; resource: ServerLoadResource; percent: number }
	| { kind: 'diskFullSoon'; diskDays: number }

// The sentence at the top of Serveur, Santé: the worst resource over its threshold (the same
// reading as the « À traiter » Serveur signal, judged at the newest point), else a disk that
// fills soon, else « Tout va bien » with the days left on the disk. `null` without collection
// or without points: the page then shows its configuration message instead.
export function serverHealthSummary(data: HealthInput): ServerHealthSummary | null {
	const last = data.points[data.points.length - 1]
	if (!data.configured || !last) return null
	const reading = readServerLoad(
		data.points.map((p) => ({ ...p, capturedAt: new Date(p.at) })),
		{ now: new Date(last.at), networkCapacityMbps: data.networkCapacityMbps },
	)
	const [problem] = findServerLoadProblems(reading)
	if (problem) {
		return { kind: 'load', resource: problem.resource, percent: Math.round(problem.percent) }
	}
	const days = Object.values(data.diskDaysUntilFull).filter((d): d is number => d !== null)
	const diskDays = days.length > 0 ? Math.max(0, Math.round(Math.min(...days))) : null
	if (diskDays !== null && diskDays < DISK_FULL_SOON_DAYS) return { kind: 'diskFullSoon', diskDays }
	return { kind: 'ok', diskDays }
}
