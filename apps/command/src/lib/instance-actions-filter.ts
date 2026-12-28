import {
	type LogEntryEventCode,
	type LogEntryFilter,
	logEntryKindSchema,
	logEntryLevelSchema,
} from '@faufil/domain'

// (mockup admin-10) — « Masquer les connexions », checked by default, leaves out the
// session starts that otherwise fill the Actions list (`excludeCodes`).
export const SESSION_START_CODES = [
	'OPERATION_PC_SESSION_STARTED',
	'OPERATION_FIELD_SESSION_STARTED',
] as const satisfies readonly LogEntryEventCode[]

export const ACTIONS_PERIODS = ['today', '24h', '7d', '30d', 'all'] as const
export type ActionsPeriod = (typeof ACTIONS_PERIODS)[number]
const PERIOD_HOURS: Record<Exclude<ActionsPeriod, 'today' | 'all'>, number> = {
	'24h': 24,
	'7d': 7 * 24,
	'30d': 30 * 24,
}

export interface ActionsFilterState {
	q: string
	kind: string
	level: string
	period: ActionsPeriod
	hideSessions: boolean
}

export const DEFAULT_ACTIONS_FILTER: ActionsFilterState = {
	q: '',
	kind: '',
	level: '',
	period: 'today',
	hideSessions: true,
}

function periodStart(period: ActionsPeriod, now: Date): Date | undefined {
	if (period === 'all') return undefined
	if (period === 'today') return new Date(now.getFullYear(), now.getMonth(), now.getDate())
	return new Date(now.getTime() - PERIOD_HOURS[period] * 3600 * 1000)
}

// The input of `instanceAdmin.listRecentActions`. No filter object when nothing filters, as
// `buildFilterCondition` expects.
export function toActionsQuery(
	state: ActionsFilterState,
	now = new Date(),
): { filter: LogEntryFilter | undefined; excludeCodes: LogEntryEventCode[] | undefined } {
	const filter: LogEntryFilter = {}
	const q = state.q.trim()
	if (q) filter.q = q
	if (state.kind) filter.kinds = [logEntryKindSchema.parse(state.kind)]
	if (state.level) filter.levels = [logEntryLevelSchema.parse(state.level)]
	const from = periodStart(state.period, now)
	if (from) filter.from = from
	return {
		filter: Object.keys(filter).length > 0 ? filter : undefined,
		excludeCodes: state.hideSessions ? [...SESSION_START_CODES] : undefined,
	}
}

// An entry's text starts with its author's name (« Agent debug est entré… »): split it there so
// the Agent badge can sit right after the name. `null` when the text does not start with it.
export function splitAuthorName(content: string, name: string | null): [string, string] | null {
	if (!name || !content.startsWith(name)) return null
	return [name, content.slice(name.length)]
}
