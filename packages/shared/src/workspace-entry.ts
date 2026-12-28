import { and, db, eq, gte, logEntries, sql } from '@faufil/db'

import { insertSystemEventTx } from './system-journal-tx'

export type WorkspaceEntrySource = 'pc' | 'field'

const SOURCE_CODE = {
	pc: 'OPERATION_PC_SESSION_STARTED',
	field: 'OPERATION_FIELD_SESSION_STARTED',
} as const

const SOURCE_APP_NAME = { pc: 'Faufil Coordination', field: 'App Terrain' } as const

// gender-neutral; lines already written keep their old wording.
export function workspaceEntryDescription(userName: string, source: WorkspaceEntrySource): string {
	return `Connexion de ${userName} (${SOURCE_APP_NAME[source]}).`
}

interface WorkspaceEntryInput {
	operationId: string
	userId: string
	userName: string
	source: WorkspaceEntrySource
	// The login session: one Journal line per person, Operation, app and session.
	session: { id: string; createdAt: Date }
}

// A page reload calls `enterWorkspace` again with the same login session: the
// server writes the line only if none exists since that session started. A logout and
// a new login make a new session, hence a new line. The advisory lock serialises two
// tabs opening at the same instant, so they can't both see "no line yet".
export async function recordWorkspaceEntry(input: WorkspaceEntryInput): Promise<void> {
	const code = SOURCE_CODE[input.source]
	// The session's age on the app clock, applied to the database clock: Better Auth
	// stamps `session.createdAt` in Node, Postgres stamps `log_entries.created_at`, and
	// the two clocks drift apart (enough, in a Docker VM, to hide a new login).
	const sessionAgeSeconds = Math.max(
		0,
		(Date.now() - new Date(input.session.createdAt).getTime()) / 1000,
	)
	const announce = await db.transaction(async (tx) => {
		await tx.execute(
			sql`select pg_advisory_xact_lock(hashtext(${`workspace-entry:${input.operationId}:${input.userId}:${input.session.id}:${input.source}`}))`,
		)
		const [existing] = await tx
			.select({ id: logEntries.id })
			.from(logEntries)
			.where(
				and(
					eq(logEntries.operationId, input.operationId),
					eq(logEntries.authorId, input.userId),
					eq(logEntries.code, code),
					gte(logEntries.createdAt, sql`now() - make_interval(secs => ${sessionAgeSeconds})`),
				),
			)
			.limit(1)
		if (existing) return null
		return insertSystemEventTx(tx, {
			operationId: input.operationId,
			actorId: input.userId,
			code,
			description: workspaceEntryDescription(input.userName, input.source),
			visibility: 'ORGANIZATION',
		})
	})
	announce?.()
}
