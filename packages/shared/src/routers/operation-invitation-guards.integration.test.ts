import {
	and,
	db,
	eq,
	logEntries,
	operationInvitations,
	operationMembers,
	operationOrganizations,
	organizations,
	pool,
	users,
} from '@faufil/db'
import {
	INVITATION_EMAIL_FAILED_MESSAGE,
	TRIAL_PARTICIPANT_LIMIT_MESSAGE,
	generateId,
} from '@faufil/domain'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
	addOrganizationMember,
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'

// The SMTP send is the one thing replaced here: the rest of @faufil/db stays real.
const sendEmail = vi.hoisted(() => vi.fn(async () => {}))
vi.mock('@faufil/db', async (importOriginal) => ({
	...(await importOriginal<typeof import('@faufil/db')>()),
	sendEmail,
}))

afterAll(async () => {
	await pool.end()
})

beforeEach(() => {
	sendEmail.mockReset()
	sendEmail.mockImplementation(async () => {})
})

const emailFailed = { code: 'INTERNAL_SERVER_ERROR', message: INVITATION_EMAIL_FAILED_MESSAGE }

function newEmail(): string {
	return `${generateId()}@example.test`
}

async function setup(tier: 'TRIAL' | 'FREE' = 'FREE') {
	const { ctx, userId: adminId } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	await db.update(organizations).set({ tier }).where(eq(organizations.id, org.id))
	const admin = createCaller(ctx)
	const operation = await admin.operation.create({
		name: 'Invitations',
		owningOrganizationId: org.id,
		type: 'REAL',
	})
	return { adminId, adminEmail: ctx.session?.user.email ?? '', org, admin, operation }
}

type Setup = Awaited<ReturnType<typeof setup>>

// An Éditeur of the Operation, scoped to `organizationId`.
async function editorOf({ org, operation }: Setup, organizationId = org.id) {
	const { ctx, userId } = await signUpAndAuthenticate()
	await addOrganizationMember(org.betterAuthOrganizationId, userId, 'EDITOR')
	await db.insert(operationMembers).values({
		id: generateId(),
		operationId: operation.id,
		userId,
		organizationId,
		role: 'EDITOR',
	})
	return createCaller(ctx)
}

async function participatingOrganization(s: Setup) {
	const other = await createOrganizationAs((await signUpAndAuthenticate()).ctx)
	await db.insert(operationOrganizations).values({
		id: generateId(),
		operationId: s.operation.id,
		organizationId: other.id,
	})
	return other
}

function invitationsTo(operationId: string, email: string) {
	return db
		.select()
		.from(operationInvitations)
		.where(
			and(eq(operationInvitations.operationId, operationId), eq(operationInvitations.email, email)),
		)
}

describe('operationInvitation.create refusals', () => {
	it('refuses an address already in the Operation (CONFLICT)', async () => {
		const s = await setup()
		await expect(
			s.admin.operationInvitation.create({
				operationId: s.operation.id,
				email: s.adminEmail.toUpperCase(),
				role: 'MEMBER',
				organizationId: s.org.id,
			}),
		).rejects.toMatchObject({ code: 'CONFLICT' })
	})

	it('refuses an Éditeur replacing a pending Admin invitation', async () => {
		const s = await setup()
		const email = newEmail()
		await s.admin.operationInvitation.create({ operationId: s.operation.id, email, role: 'ADMIN' })
		const editor = await editorOf(s)
		await expect(
			editor.operationInvitation.create({
				operationId: s.operation.id,
				email,
				role: 'MEMBER',
				organizationId: s.org.id,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		const [invitation] = await invitationsTo(s.operation.id, email)
		expect(invitation?.role).toBe('ADMIN')
	})

	it('refuses an Éditeur replacing a pending invitation of another Organization', async () => {
		const s = await setup()
		const other = await participatingOrganization(s)
		const email = newEmail()
		await s.admin.operationInvitation.create({
			operationId: s.operation.id,
			email,
			role: 'MEMBER',
			organizationId: other.id,
		})
		const editor = await editorOf(s)
		await expect(
			editor.operationInvitation.create({
				operationId: s.operation.id,
				email,
				role: 'MEMBER',
				organizationId: s.org.id,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		const [invitation] = await invitationsTo(s.operation.id, email)
		expect(invitation?.organizationId).toBe(other.id)
	})

	it('refuses an Organization that does not participate in the Operation', async () => {
		const s = await setup()
		const outsider = await createOrganizationAs((await signUpAndAuthenticate()).ctx)
		await expect(
			s.admin.operationInvitation.create({
				operationId: s.operation.id,
				email: newEmail(),
				role: 'MEMBER',
				organizationId: outsider.id,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})

describe('operationInvitation email failure', () => {
	it('keeps no new invitation when the email does not leave', async () => {
		const s = await setup()
		const email = newEmail()
		sendEmail.mockRejectedValueOnce(new Error('SMTP down'))
		await expect(
			s.admin.operationInvitation.create({
				operationId: s.operation.id,
				email,
				role: 'MEMBER',
				organizationId: s.org.id,
			}),
		).rejects.toMatchObject(emailFailed)
		expect(await invitationsTo(s.operation.id, email)).toEqual([])
	})

	it('leaves an existing invitation unchanged when re-inviting fails', async () => {
		const s = await setup()
		const email = newEmail()
		const operationId = s.operation.id
		const first = await s.admin.operationInvitation.create({
			operationId,
			email,
			role: 'MEMBER',
			organizationId: s.org.id,
		})
		sendEmail.mockRejectedValueOnce(new Error('SMTP down'))
		await expect(
			s.admin.operationInvitation.create({ operationId, email, role: 'OBSERVER' }),
		).rejects.toMatchObject(emailFailed)
		const [after] = await invitationsTo(operationId, email)
		expect(after).toMatchObject({
			role: 'MEMBER',
			organizationId: s.org.id,
			expiresAt: first.expiresAt,
		})
	})

	it('does not push expiresAt back when resend fails', async () => {
		const s = await setup()
		const invitation = await s.admin.operationInvitation.create({
			operationId: s.operation.id,
			email: newEmail(),
			role: 'MEMBER',
			organizationId: s.org.id,
		})
		sendEmail.mockRejectedValueOnce(new Error('SMTP down'))
		await expect(s.admin.operationInvitation.resend({ id: invitation.id })).rejects.toMatchObject(
			emailFailed,
		)
		const [after] = await invitationsTo(s.operation.id, invitation.email)
		expect(after?.expiresAt).toEqual(invitation.expiresAt)
	})
})

describe('operationInvitation trial and concurrency', () => {
	it('in a trial at 25, refuses to resend an expired invitation', async () => {
		const s = await setup('TRIAL')
		for (let i = 0; i < 23; i++) {
			const id = generateId()
			await db
				.insert(users)
				.values({ id, name: id, email: `${id}@example.test`, emailVerified: false })
			await db.insert(operationMembers).values({
				id: generateId(),
				operationId: s.operation.id,
				userId: id,
				organizationId: s.org.id,
				role: 'MEMBER',
			})
		}
		const invite = (email: string) =>
			s.admin.operationInvitation.create({
				operationId: s.operation.id,
				email,
				role: 'MEMBER',
				organizationId: s.org.id,
			})
		const expired = await invite(newEmail()) // the 25th
		await db
			.update(operationInvitations)
			.set({ expiresAt: new Date(Date.now() - 60_000) })
			.where(eq(operationInvitations.id, expired.id))
		await invite(newEmail()) // the 25th again, the expired one no longer counts
		await expect(s.admin.operationInvitation.resend({ id: expired.id })).rejects.toMatchObject({
			code: 'FORBIDDEN',
			message: TRIAL_PARTICIPANT_LIMIT_MESSAGE,
		})
	})

	it('two simultaneous invitations of an unknown address leave one invitation and one account', async () => {
		const s = await setup()
		const email = newEmail()
		const create = () =>
			s.admin.operationInvitation.create({
				operationId: s.operation.id,
				email,
				role: 'MEMBER',
				organizationId: s.org.id,
			})
		const results = await Promise.allSettled([create(), create()])
		expect(results.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled'])
		expect(await invitationsTo(s.operation.id, email)).toHaveLength(1)
		expect(await db.select().from(users).where(eq(users.email, email))).toHaveLength(1)
	})

	it('writes a Journal line when the invitee declines', async () => {
		const s = await setup()
		const { ctx: inviteeCtx, userId: inviteeId } = await signUpAndAuthenticate()
		const invitation = await s.admin.operationInvitation.create({
			operationId: s.operation.id,
			email: inviteeCtx.session?.user.email ?? '',
			role: 'MEMBER',
			organizationId: s.org.id,
		})
		await createCaller(inviteeCtx).operationInvitation.decline({ id: invitation.id })
		const line = await waitFor(async () => {
			const [row] = await db
				.select()
				.from(logEntries)
				.where(
					and(
						eq(logEntries.operationId, s.operation.id),
						eq(logEntries.code, 'OPERATION_INVITATION_DECLINED'),
					),
				)
			return row
		})
		expect(line).toMatchObject({ authorId: inviteeId, level: '2', visibility: 'OPERATION' })
	})
})
