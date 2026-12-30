// Where the push dispatcher reads `system` Journal entries from: a bus of its own, fed by
// `logSystemEvent`, server-side only. The realtime `logEntry.created` event can't be that
// source: it needs an author to show, so an entry without one never reached the push.
import type {
	AlertCause,
	LogEntryEventCode,
	LogEntryLevel,
	LogEntryTargetType,
} from '@faufil/domain'
import { createEventBus } from '@faufil/realtime'

import { LOG_EVENT_CODE_LEVEL } from '../log-levels'
import type { DispatchLogEntry } from './resolve-recipients'

// The part of a written `system` entry (`LogSystemEventInput` in system-journal.ts, plus its
// id) the push reads. Typed here so the Journal write and this bus don't import each other.
export interface PushSourceEntry {
	id: string
	operationId: string
	actorId: string | null
	code: LogEntryEventCode
	level?: LogEntryLevel
	targetType?: LogEntryTargetType
	targetId?: string
	notifyAuthor?: boolean
	alertId?: string
	alertCause?: AlertCause
	autoAdvance?: boolean
	newStatusCode?: string // An Operation's opening (operation-opened.ts)
}

export const pushSourceBus = createEventBus<{ entry: DispatchLogEntry }>()

// An entry without an author is a push candidate only when it is a detected fact
// (`notifyAuthor`, an arrival from a Tracker reading). The other authorless entries (an
// Alerte whose person is gone, an Operation closed at its planned end) stay silent.
export function emitPushSource(entry: PushSourceEntry): void {
	const notifyAuthor = entry.notifyAuthor === true
	if (entry.actorId === null && !notifyAuthor) return
	pushSourceBus.emit('entry', {
		id: entry.id,
		operationId: entry.operationId,
		authorId: entry.actorId,
		code: entry.code,
		level: entry.level ?? LOG_EVENT_CODE_LEVEL[entry.code],
		targetType: entry.targetType ?? null,
		targetId: entry.targetId ?? null,
		notifyAuthor,
		...(entry.alertId ? { alertId: entry.alertId } : {}),
		...(entry.alertCause ? { alertCause: entry.alertCause } : {}),
		...(entry.autoAdvance ? { autoAdvance: true } : {}),
		...(entry.newStatusCode ? { newStatusCode: entry.newStatusCode } : {}),
	})
}
