import {
	alerts,
	and,
	assignments,
	db,
	eq,
	inArray,
	logEntries,
	messageReads,
	messages,
	operationMembers,
	operations,
	pool,
	soloOutings,
	users,
} from '@faufil/db'
import { generateId } from '@faufil/domain'
import { afterAll, describe, expect, it, vi } from 'vitest'

import { sweepExpiredOperationHistory } from './history-retention'
import { unreadCountsByThread } from './routers/message-unread'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from './testing/router-harness'

// The sweep's last step, made to fail for one chosen Operation.
const failFor = vi.hoisted(() => new Set<string>())
vi.mock('./routers/message-attachment-removal', async (importOriginal) => {
	const actual = await importOriginal<typeof import('./routers/message-attachment-removal')>()
	return {
		...actual,
		removeOperationAttachments: async (
			...args: Parameters<typeof actual.removeOperationAttachments>
		) => {
			if (failFor.has(args[1])) throw new Error('injected failure')
			return actual.removeOperationAttachments(...args)
		},
	}
})

afterAll(async () => {
	await pool.end()
})

const DAY_MS = 24 * 60 * 60 * 1000
const ago = (days: number) => new Date(Date.now() - days * DAY_MS)

async function rename(userId: string, name: string) {
	const [row] = await db
		.update(users)
		.set({ name })
		.where(eq(users.id, userId))
		.returning({ email: users.email })
	return row.email
}

async function systemEntry(operationId: string, content: string, target = {}) {
	await db.insert(logEntries).values({
		id: generateId(),
		operationId,
		kind: 'system',
		content,
		visibility: 'OPERATION',
		...target,
	})
}

// Jean coordinates (ADMIN), Jeanne is in the field on the Moyen, Zoë (C.) is a member.
// Two Messages, one each way, each read by the other; an Alerte taken in charge then
// closed; a Sortie en solo; Journal entries naming all three.
async function operationWithPeople(closed = true) {
	const jean = await signUpAndAuthenticate()
	const jeanne = await signUpAndAuthenticate()
	const zoe = await signUpAndAuthenticate()
	await rename(jean.userId, 'Jean')
	const jeanneEmail = await rename(jeanne.userId, 'Jeanne')
	await rename(zoe.userId, 'Zoë (C.)')
	const org = await createOrganizationAs(jean.ctx)
	const { operation, asset } = await createOperationWithAssetAs(jean.ctx, org.id)
	for (const user of [jeanne, zoe]) {
		await db.insert(operationMembers).values({
			id: generateId(),
			operationId: operation.id,
			userId: user.userId,
			organizationId: org.id,
			role: 'MEMBER',
		})
	}
	await db.insert(assignments).values({
		id: generateId(),
		operationId: operation.id,
		userId: jeanne.userId,
		assetId: asset.id,
		startedAt: ago(200),
	})
	const down = generateId()
	const up = generateId()
	await db.insert(messages).values([
		{
			id: down,
			operationId: operation.id,
			targetType: 'operation',
			authorId: jean.userId,
			authorOrganizationId: org.id,
			text: 'Jeanne, rentrez',
			createdAt: ago(190),
		},
		{
			id: up,
			operationId: operation.id,
			targetType: 'asset',
			targetAssetId: asset.id,
			authorId: jeanne.userId,
			authorOrganizationId: org.id,
			text: 'Jean, bien reçu',
			createdAt: ago(189),
		},
	])
	await db.insert(messageReads).values([
		{ id: generateId(), messageId: down, userId: jeanne.userId },
		{ id: generateId(), messageId: up, userId: jean.userId },
	])
	await db.insert(alerts).values({
		id: generateId(),
		operationId: operation.id,
		assetId: asset.id,
		userId: jeanne.userId,
		cause: 'sos',
		state: 'closed',
		openedAt: ago(189),
		acknowledgedAt: ago(189),
		acknowledgedBy: jean.userId,
		closedAt: ago(189),
		closedBy: jean.userId,
		lastLat: 45.1,
		lastLon: 6.1,
	})
	await db.insert(soloOutings).values({
		id: generateId(),
		operationId: operation.id,
		assetId: asset.id,
		userId: jeanne.userId,
		startedBy: jeanne.userId,
		endedBy: jean.userId,
		startedAt: ago(188),
		endedAt: ago(188),
		plannedEndAt: ago(188),
		checkInIntervalMinutes: 60,
		graceMinutes: 5,
		signalLostMinutes: 30,
		nextCheckInDueAt: ago(188),
	})
	await systemEntry(operation.id, 'Jean: Jeanne, rentrez', {
		targetType: 'message',
		targetId: down,
	})
	await systemEntry(operation.id, 'Jeanne → VSAV, par Jean', {
		targetType: 'asset',
		targetId: asset.id,
		targetLabel: 'VSAV',
	})
	await systemEntry(operation.id, `${jeanneEmail} est entrée par un lien`)
	await systemEntry(operation.id, 'Zoë (C.) retirée par Jean')
	if (closed) {
		await db
			.update(operations)
			.set({ status: 'CLOSED', closedAt: ago(181) })
			.where(eq(operations.id, operation.id))
	}
	return { jean, jeanne, operation, asset, jeanneEmail, down, up }
}

async function readMessages(ctx: Parameters<typeof createCaller>[0], operationId: string) {
	const caller = createCaller(ctx)
	const all = await caller.message.list({ operationId, kind: 'target', targetType: 'operation' })
	return all
}

async function journal(operationId: string) {
	const rows = await db
		.select({ content: logEntries.content, targetLabel: logEntries.targetLabel })
		.from(logEntries)
		.where(and(eq(logEntries.operationId, operationId), eq(logEntries.kind, 'system')))
	return rows.flatMap((row) => [row.content, row.targetLabel ?? ''])
}

async function peopleLeft(operationId: string) {
	const messageRows = await db
		.select({ id: messages.id, authorId: messages.authorId })
		.from(messages)
		.where(eq(messages.operationId, operationId))
	const reads = await db
		.select()
		.from(messageReads)
		.where(
			inArray(
				messageReads.messageId,
				messageRows.map((row) => row.id),
			),
		)
	const alertRows = await db.select().from(alerts).where(eq(alerts.operationId, operationId))
	const outings = await db
		.select()
		.from(soloOutings)
		.where(eq(soloOutings.operationId, operationId))
	return [
		...messageRows.map((row) => row.authorId),
		...reads.map((row) => row.userId),
		...alertRows.flatMap((row) => [row.userId, row.acknowledgedBy, row.closedBy]),
		...outings.flatMap((row) => [row.userId, row.startedBy, row.endedBy]),
	].filter((id) => id !== null)
}

async function unread(userId: string, operationId: string) {
	const field = await unreadCountsByThread(userId, operationId, 'field')
	const ascending = await unreadCountsByThread(userId, operationId, 'ascending')
	return [...field.values(), ...ascending.values()].reduce((sum, n) => sum + n, 0)
}

describe('retention sweep: Messages, Alertes, Sorties en solo', () => {
	it('removes every person and name, and keeps each Message as it read', async () => {
		const f = await operationWithPeople()
		const other = await operationWithPeople(false)
		// Same people in another, open Operation: Jeanne is a member there too.
		await db.insert(operationMembers).values({
			id: generateId(),
			operationId: other.operation.id,
			userId: f.jeanne.userId,
			organizationId: (
				await db.select().from(operations).where(eq(operations.id, other.operation.id))
			)[0].owningOrganizationId as string,
			role: 'MEMBER',
		})
		const caller = createCaller(f.jean.ctx)
		const beforeAsset = await caller.message.list({
			operationId: f.operation.id,
			kind: 'target',
			targetType: 'asset',
			targetAssetId: f.asset.id,
		})
		const before = [...(await readMessages(f.jean.ctx, f.operation.id)), ...beforeAsset]
		const otherBefore = await journal(other.operation.id)

		await sweepExpiredOperationHistory(new Date())

		expect(await peopleLeft(f.operation.id)).toEqual([])
		const text = (await journal(f.operation.id)).join('\n')
		const outsideMessages = text.replace('Nom retiré: Jeanne, rentrez', '')
		for (const name of ['Jean', 'Jeanne', 'Zoë', f.jeanneEmail]) {
			expect(outsideMessages).not.toMatch(new RegExp(`(^|[^\\p{L}])${name}([^\\p{L}]|$)`, 'u'))
		}
		// The text written in a Message stays: only the author of its entry goes.
		expect(text).toContain('Nom retiré: Jeanne, rentrez')
		expect(text).toContain('Nom retiré → VSAV, par Nom retiré')
		expect(text).toContain('Nom retiré retirée par Nom retiré')

		const afterAsset = await caller.message.list({
			operationId: f.operation.id,
			kind: 'target',
			targetType: 'asset',
			targetAssetId: f.asset.id,
		})
		const after = [...(await readMessages(f.jean.ctx, f.operation.id)), ...afterAsset]
		const shape = (rows: typeof before) =>
			rows.map((row) => [row.id, row.isDescending, row.authorAssetId, row.text])
		expect(shape(after)).toEqual(shape(before))
		expect(before.find((row) => row.id === f.down)?.isDescending).toBe(true)
		expect(before.find((row) => row.id === f.up)?.authorAssetId).toBe(f.asset.id)
		expect(after.every((row) => row.authorNameRemoved && row.authorName === null)).toBe(true)

		// Alerte and Sortie keep cause, times and position.
		const [alert] = await db.select().from(alerts).where(eq(alerts.operationId, f.operation.id))
		expect(alert).toMatchObject({ cause: 'sos', state: 'closed', lastLat: 45.1 })

		// The other Operation with the same people did not change.
		expect(await journal(other.operation.id)).toEqual(otherBefore)
		expect((await peopleLeft(other.operation.id)).length).toBeGreaterThan(0)
	})

	it('leaves no Message unread, reopened or not', async () => {
		const f = await operationWithPeople()
		expect(await unread(f.jean.userId, f.operation.id)).toBe(0)
		expect(await unread(f.jeanne.userId, f.operation.id)).toBe(0)

		await sweepExpiredOperationHistory(new Date())
		expect(await unread(f.jean.userId, f.operation.id)).toBe(0)
		expect(await unread(f.jeanne.userId, f.operation.id)).toBe(0)

		await createCaller(f.jean.ctx).operation.update({ id: f.operation.id, status: 'ACTIVE' })
		expect(await unread(f.jean.userId, f.operation.id)).toBe(0)
		expect(await unread(f.jeanne.userId, f.operation.id)).toBe(0)
	})

	it('changes nothing on a second sweep', async () => {
		const f = await operationWithPeople()
		await sweepExpiredOperationHistory(new Date())
		const journalAfter = await journal(f.operation.id)
		const messagesAfter = await db
			.select()
			.from(messages)
			.where(eq(messages.operationId, f.operation.id))

		await sweepExpiredOperationHistory(new Date())
		expect(await journal(f.operation.id)).toEqual(journalAfter)
		expect(
			await db.select().from(messages).where(eq(messages.operationId, f.operation.id)),
		).toEqual(messagesAfter)
	})

	it('rolls back the whole Operation when a step fails', async () => {
		const f = await operationWithPeople()
		const journalBefore = await journal(f.operation.id)
		failFor.add(f.operation.id)
		try {
			await expect(sweepExpiredOperationHistory(new Date())).rejects.toThrow('injected failure')
		} finally {
			failFor.delete(f.operation.id)
		}
		expect(await journal(f.operation.id)).toEqual(journalBefore)
		expect((await peopleLeft(f.operation.id)).length).toBe(10)
		const [row] = await db
			.select({ snapshot: messages.authorWasDescending })
			.from(messages)
			.where(eq(messages.id, f.down))
		expect(row.snapshot).toBeNull()
	})

	it('catches up an Operation anonymized before the sweep covered Messages', async () => {
		const f = await operationWithPeople()
		// Anonymized by the former sweep: History done, Messages and the rest left.
		await db
			.update(assignments)
			.set({ userId: null })
			.where(eq(assignments.operationId, f.operation.id))
		await db
			.update(operations)
			.set({ historyAnonymizedAt: ago(1) })
			.where(eq(operations.id, f.operation.id))

		const result = await sweepExpiredOperationHistory(new Date())

		expect(result.peopleCaughtUp).toBeGreaterThanOrEqual(1)
		expect(await peopleLeft(f.operation.id)).toEqual([])
		expect((await journal(f.operation.id)).join('\n')).toContain('Nom retiré: Jeanne, rentrez')
		const [down] = await db.select().from(messages).where(eq(messages.id, f.down))
		expect(down.authorWasDescending).toBe(true)
	})
})
