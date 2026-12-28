// The open Alerte that turns a Moyen's card red. `battery_low` is
// information only and never counts as an alarm.
export type MoyenAlarmCause = 'sos' | 'check_in_missed' | 'no_movement' | 'signal_lost'

export interface MoyenAlarm {
	cause: MoyenAlarmCause
	openedAt: Date
}

const ALARM_RANK: Record<MoyenAlarmCause, number> = {
	sos: 0,
	check_in_missed: 1,
	no_movement: 2,
	signal_lost: 3,
}

export function isMoyenAlarmCause(cause: string): cause is MoyenAlarmCause {
	return cause in ALARM_RANK
}

// The open Alerte of each Moyen that has one; `battery_low` and closed Alertes don't count.
export function alarmsByAsset(
	alerts: readonly { assetId: string; cause: string; state: string; openedAt: string }[],
): Map<string, MoyenAlarm> {
	const byAsset = new Map<string, MoyenAlarm>()
	for (const alert of alerts) {
		if (alert.state === 'closed' || !isMoyenAlarmCause(alert.cause)) continue
		const alarm = { cause: alert.cause, openedAt: new Date(alert.openedAt) }
		const known = byAsset.get(alert.assetId)
		byAsset.set(alert.assetId, known ? gravestAlarm(known, alarm) : alarm)
	}
	return byAsset
}

// A card fades while another Moyen is selected or hovered, unless it is in alarm: the
// operator must never lose sight of it.
export function isAttenuated(hasAnyFocus: boolean, isFocused: boolean, inAlarm: boolean): boolean {
	return hasAnyFocus && !isFocused && !inAlarm
}

// Something is selected or hovered, and this Moyen is neither: the list fades it.
export function isAttenuatedAsset(
	assetId: string,
	selectedAssetIds: Set<string>,
	hoveredAssetId: string | null | undefined,
	inAlarm: boolean,
): boolean {
	const hasAnyFocus = selectedAssetIds.size > 0 || (hoveredAssetId ?? null) !== null
	const isFocused = selectedAssetIds.has(assetId) || hoveredAssetId === assetId
	return isAttenuated(hasAnyFocus, isFocused, inAlarm)
}

// One alarm per Moyen: the gravest cause, then the oldest.
export function gravestAlarm(a: MoyenAlarm, b: MoyenAlarm): MoyenAlarm {
	const byCause = ALARM_RANK[a.cause] - ALARM_RANK[b.cause]
	if (byCause !== 0) return byCause < 0 ? a : b
	return a.openedAt.getTime() <= b.openedAt.getTime() ? a : b
}
