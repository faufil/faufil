// Completing an invited account needs the secret from the invitation email; the
// invitation id that members can read is not enough.
import { auth, db, eq, operationMembers, pool, sessions, users } from '@faufil/db'
import { generateId } from '@faufil/domain'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
	addOrganizationMember,
	anonymousCtx,
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from './testing/router-harness'

const sendEmail = vi.hoisted(() => vi.fn(async (_email: { to: string; html: string }) => {}))
vi.mock('@faufil/db', async (importOriginal) => ({
	...(await importOriginal<typeof import('@faufil/db')>()),
	sendEmail,
}))

afterAll(async () => {
	await pool.end()
})

beforeEach(() => {
	sendEmail.mockClear()
})

const password = 'correct-horse-battery-staple'

function newEmail(): string {
	return `shell-${generateId()}@example.test`
}

// The secret in the last email sent to `to`, or null when its link carries none.
function codeSentTo(to: string): string | null {
	const email = sendEmail.mock.calls
		.map(([sent]) => sent)
		.filter((sent) => sent.to === to)
		.at(-1)
	if (!email) throw new Error(`no email sent to ${to}`)
	return /#code=([\w-]+)/.exec(email.html)?.[1] ?? null
}

async function inviteToOperation(role: 'OBSERVER' | 'MEMBER' = 'MEMBER') {
	const { ctx: adminCtx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(adminCtx)
	const admin = createCaller(adminCtx)
	const operation = await admin.operation.create({
		name: 'Shell account',
		owningOrganizationId: org.id,
		type: 'REAL',
	})
	const email = newEmail()
	const invitation = await admin.operationInvitation.create({
		operationId: operation.id,
		email,
		role,
		organizationId: org.id,
	})
	return { admin, org, operation, email, invitation }
}

describe('operationInvitation.completeShellAccount', () => {
	it('lets the holder of the emailed secret complete the account once, then sign in and accept', async () => {
		const { admin, operation, email, invitation } = await inviteToOperation()
		const code = codeSentTo(email)
		expect(code).not.toBeNull()
		const anonymous = createCaller(anonymousCtx).operationInvitation
		const input = {
			invitationId: invitation.id,
			code: code ?? '',
			name: 'Invitée',
			newPassword: password,
		}

		await anonymous.completeShellAccount(input)
		expect((await anonymous.get({ id: invitation.id }))?.isShellAccount).toBe(false)
		await expect(
			anonymous.completeShellAccount({ ...input, newPassword: 'another-password' }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		const signedIn = await auth.api.signInEmail({ body: { email, password } })
		const [session] = await db.select().from(sessions).where(eq(sessions.userId, signedIn.user.id))
		const inviteeCtx = { session: { session, user: signedIn.user } } as never
		await createCaller(inviteeCtx).operationInvitation.accept({ id: invitation.id })
		const members = await admin.operationMember.list({ operationId: operation.id })
		expect(members.map((m) => m.userEmail)).toContain(email)
	})

	it("refuses an Observer who knows the invitation id, and doesn't list it to them", async () => {
		const { operation, email, invitation } = await inviteToOperation()
		const { userId, ctx: observerCtx } = await signUpAndAuthenticate()
		await db
			.insert(operationMembers)
			.values({ id: generateId(), operationId: operation.id, userId, role: 'OBSERVER' })
		const observer = createCaller(observerCtx)

		await expect(
			observer.operationInvitation.list({ operationId: operation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		await expect(
			observer.operationInvitation.completeShellAccount({
				invitationId: invitation.id,
				code: 'guessed',
				name: 'Pirate',
				newPassword: password,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		await expect(auth.api.signInEmail({ body: { email, password } })).rejects.toThrow()
	})

	it('makes the previous secret stop working when the invitation is re-sent', async () => {
		const { admin, email, invitation } = await inviteToOperation()
		const first = codeSentTo(email)
		await admin.operationInvitation.resend({ id: invitation.id })
		const second = codeSentTo(email)
		expect(second).not.toBe(first)

		const complete = (code: string | null) =>
			createCaller(anonymousCtx).operationInvitation.completeShellAccount({
				invitationId: invitation.id,
				code: code ?? '',
				name: 'Invitée',
				newPassword: password,
			})
		await expect(complete(first)).rejects.toMatchObject({ code: 'FORBIDDEN' })
		await complete(second)
	})

	it('sends no secret to an account already in use, and refuses to complete it', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Used account',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		// A magic-link account: no password, but a session.
		const email = newEmail()
		const userId = generateId()
		await db.insert(users).values({ id: userId, name: email, email, emailVerified: true })
		await db.insert(sessions).values({
			id: generateId(),
			userId,
			token: generateId(),
			expiresAt: new Date(Date.now() + 3_600_000),
			createdAt: new Date(),
			updatedAt: new Date(),
		})

		const invitation = await createCaller(adminCtx).operationInvitation.create({
			operationId: operation.id,
			email,
			role: 'OBSERVER',
		})
		expect(codeSentTo(email)).toBeNull()
		const anonymous = createCaller(anonymousCtx).operationInvitation
		expect((await anonymous.get({ id: invitation.id }))?.isShellAccount).toBe(false)
		await expect(
			anonymous.completeShellAccount({
				invitationId: invitation.id,
				code: 'anything',
				name: 'Pirate',
				newPassword: password,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})

describe('organizationInvitation.completeShellAccount', () => {
	it('needs the emailed secret, and the list is for Admin and Éditeur only', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const email = newEmail()
		const invitation = await createCaller(adminCtx).organizationInvitation.create({
			organizationId: org.id,
			email,
			role: 'MEMBER',
		})
		const { userId: memberId, ctx: memberCtx } = await signUpAndAuthenticate()
		await addOrganizationMember(org.betterAuthOrganizationId, memberId, 'MEMBER')
		await expect(
			createCaller(memberCtx).organizationInvitation.list({ organizationId: org.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		const anonymous = createCaller(anonymousCtx).organizationInvitation
		const input = { invitationId: invitation.id, name: 'Invitée', newPassword: password }
		await expect(
			anonymous.completeShellAccount({ ...input, code: 'guessed' }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		await anonymous.completeShellAccount({ ...input, code: codeSentTo(email) ?? '' })
		const signedIn = await auth.api.signInEmail({ body: { email, password } })
		expect(signedIn.user.name).toBe('Invitée')
	})
})
