import {
	and,
	count,
	db,
	eq,
	operationInvitations,
	organizationInvitations,
	organizations,
	pool,
} from '@faufil/db'
import { TRIAL_INVITATION_LIMIT_MESSAGE, generateId } from '@faufil/domain'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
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

const refused = { code: 'TOO_MANY_REQUESTS', message: TRIAL_INVITATION_LIMIT_MESSAGE }

function newEmail(): string {
	return `${generateId()}@example.test`
}

// A fresh Organisation of `tier` (the quota is per Organisation, so tests never share one) and an
// Operation it owns, both administered by `admin`.
async function setup(tier: 'TRIAL' | 'FREE' | 'PAID') {
	const { ctx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	await db.update(organizations).set({ tier }).where(eq(organizations.id, org.id))
	const admin = createCaller(ctx)
	const operation = await admin.operation.create({
		name: 'Invitations',
		owningOrganizationId: org.id,
		type: 'REAL',
	})
	const inviteToOrganization = (email: string) =>
		admin.organizationInvitation.create({ organizationId: org.id, email, role: 'MEMBER' })
	// An observer does not count toward the 25 participants of the trial.
	const inviteToOperation = (email: string) =>
		admin.operationInvitation.create({ operationId: operation.id, email, role: 'OBSERVER' })
	return { org, admin, operation, inviteToOrganization, inviteToOperation }
}

async function pendingOperationInvitations(operationId: string, email: string) {
	const [row] = await db
		.select({ n: count() })
		.from(operationInvitations)
		.where(
			and(eq(operationInvitations.operationId, operationId), eq(operationInvitations.email, email)),
		)
	return row?.n ?? 0
}

describe('Essai: e-mails d’invitation limités', () => {
	it('refuses the 51st email of the Organisation, Operation and Organisation invitations together', async () => {
		const { org, inviteToOrganization, inviteToOperation } = await setup('TRIAL')
		for (let i = 0; i < 25; i++) await inviteToOrganization(newEmail())
		for (let i = 0; i < 25; i++) await inviteToOperation(newEmail())
		expect(sendEmail).toHaveBeenCalledTimes(50)

		const late = newEmail()
		await expect(inviteToOrganization(late)).rejects.toMatchObject(refused)
		await expect(inviteToOperation(late)).rejects.toMatchObject(refused)
		expect(sendEmail).toHaveBeenCalledTimes(50)
		// Nothing written for the refused address.
		const rows = await db
			.select({ id: organizationInvitations.id })
			.from(organizationInvitations)
			.where(
				and(
					eq(organizationInvitations.organizationId, org.id),
					eq(organizationInvitations.email, late),
				),
			)
		expect(rows).toHaveLength(0)
	})

	it('refuses the 4th email to one address, re-sends and cancellations included', async () => {
		const { admin, operation, inviteToOperation } = await setup('TRIAL')
		const email = newEmail()
		const first = await inviteToOperation(email)
		await admin.operationInvitation.resend({ id: first.id })
		await admin.operationInvitation.cancel({ id: first.id })
		await inviteToOperation(email) // 3rd
		expect(sendEmail).toHaveBeenCalledTimes(3)

		await expect(inviteToOperation(email)).rejects.toMatchObject(refused)
		expect(await pendingOperationInvitations(operation.id, email)).toBe(2) // cancelled + pending
		// Another address is still free.
		await inviteToOperation(newEmail())
	})

	it('counts `Test@` and `test@` together', async () => {
		const { inviteToOrganization } = await setup('TRIAL')
		const local = generateId()
		await inviteToOrganization(`Test${local}@example.test`)
		await inviteToOrganization(`test${local}@example.test`)
		await inviteToOrganization(`TEST${local}@EXAMPLE.TEST`)
		await expect(inviteToOrganization(`tEsT${local}@example.test`)).rejects.toMatchObject(refused)
	})

	it('counts Organisation re-sends', async () => {
		const { admin, inviteToOrganization } = await setup('TRIAL')
		const invitation = await inviteToOrganization(newEmail())
		await admin.organizationInvitation.resend({ id: invitation.id })
		await admin.organizationInvitation.resend({ id: invitation.id })
		await expect(admin.organizationInvitation.resend({ id: invitation.id })).rejects.toMatchObject(
			refused,
		)
	})

	it('a failed send does not consume the quota', async () => {
		const { inviteToOrganization, inviteToOperation } = await setup('TRIAL')
		const email = newEmail()
		sendEmail.mockRejectedValue(new Error('SMTP down'))
		for (let i = 0; i < 4; i++) {
			await expect(inviteToOperation(email)).rejects.toThrow()
			await expect(inviteToOrganization(email)).rejects.toThrow()
		}
		sendEmail.mockImplementation(async () => {})
		await inviteToOperation(email)
		await inviteToOperation(email)
		await inviteToOrganization(email)
	})

	it.each(['FREE', 'PAID'] as const)('never limits a %s Organisation', async (tier) => {
		const { inviteToOrganization } = await setup(tier)
		const email = newEmail()
		for (let i = 0; i < 5; i++) await inviteToOrganization(email)
		expect(sendEmail).toHaveBeenCalledTimes(5)
	})
})
