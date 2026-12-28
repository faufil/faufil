// The phone's measures of the day's Suivi, one a minute, written straight into
// `phone_measures` and following the mockup (docs/design-refs/2601-rejeu-suivi/01): the network
// lost twice, 2G while the sending slows, the app stopped from 10:53 to 11:02 for lack of memory,
// the power saver on while points leave every 15 minutes.
import { MINUTE } from './phone-replay-seed'
import { psql } from './psql'

type Ids = { operationId: string; userId: string }

/** [from, network] until the next entry, in local time. */
const NETWORKS: [string, string][] = [
	['08:32', 'wifi'],
	['08:37', '4g'],
	['09:24', '3g'],
	['09:33', 'none'],
	['09:47', '4g'],
	['10:30', '2g'],
	['10:43', 'none'],
	['11:20', '4g'],
	['11:58', '5g'],
	['12:35', 'wifi'],
]
const SIGNAL: Record<string, number> = { wifi: 4, '5g': 4, '4g': 3, '3g': 2, '2g': 1, none: 0 }
/** Battery points lost per hour on each network. */
const DRAIN: Record<string, number> = { wifi: 3, '5g': 7, '4g': 5, '3g': 7, '2g': 8, none: 9 }
const APP: [string, string][] = [
	['08:32', 'foreground'],
	['08:40', 'background'],
	['09:46', 'foreground'],
	['09:51', 'background'],
	['11:28', 'saver'],
	['11:58', 'background'],
	['12:38', 'foreground'],
]

const minutesOf = (hhmm: string) => {
	const [h, m] = hhmm.split(':').map(Number) as [number, number]
	return h * 60 + m
}
const valueAt = (list: [string, string][], minute: number) =>
	(list.filter(([from]) => minutesOf(from) <= minute).at(-1) as [string, string])[1]

export function insertMeasures(day: number, ids: Ids) {
	const rows: string[] = []
	let battery = 92
	for (let minute = minutesOf('08:32'); minute <= minutesOf('12:42'); minute++) {
		const network = valueAt(NETWORKS, minute)
		battery -= (DRAIN[network] as number) / 60
		// Nothing written while the app was stopped; the next launch says why.
		if (minute > minutesOf('10:52') && minute < minutesOf('11:02')) continue
		const relaunched = minute >= minutesOf('11:02')
		const app = valueAt(APP, minute)
		const signal = Math.max(0, (SIGNAL[network] as number) - (minute % 7 === 0 ? 1 : 0))
		const cells = [
			`'${new Date(day + minute * MINUTE).toISOString()}'`,
			Math.round(battery),
			`'${network}'`,
			network === 'none' ? 0 : signal,
			app === 'saver',
			`'${app === 'saver' ? 'background' : app}'`,
			`'${relaunched ? 'launch-2' : 'launch-1'}'`,
			minute,
			minute === minutesOf('11:02') ? `'low_memory'` : 'NULL',
		]
		rows.push(
			`(gen_random_uuid(), '${ids.userId}', '${ids.operationId}', 'phone', false, ${cells.join(', ')})`,
		)
	}
	psql(
		`INSERT INTO phone_measures (id, user_id, operation_id, source, is_charging, captured_at, battery_level, network, signal, power_saver, app_state, launch_id, seq, exit_reason) VALUES ${rows.join(',')}`,
	)
}
