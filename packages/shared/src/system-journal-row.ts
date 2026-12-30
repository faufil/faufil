import type { logEntries } from '@faufil/db'

import { LOG_EVENT_CODE_LEVEL } from './log-levels'
import type { LogSystemEventInput } from './system-journal'

// The `log_entries` row of a `system` entry: one mapping for the plain write
// and for the one inside a caller's transaction.
export function systemEventValues(
	id: string,
	input: LogSystemEventInput,
): typeof logEntries.$inferInsert {
	return {
		id,
		operationId: input.operationId,
		authorId: input.actorId,
		kind: 'system',
		content: input.description,
		visibility: input.visibility,
		targetType: input.targetType ?? null,
		targetId: input.targetId ?? null,
		targetLabel: input.targetLabel ?? null,
		code: input.code,
		level: input.level ?? LOG_EVENT_CODE_LEVEL[input.code],
		newStatusCode: input.newStatusCode ?? null,
		occurredAt: input.occurredAt ?? null,
		relayedRecordId: input.relayedRecordId ?? null,
	}
}
