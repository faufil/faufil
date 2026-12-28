import {
	authMembers,
	authOrganizations,
	db,
	eq,
	instanceManagers,
	organizations,
	pool,
	users,
	waitlistSignups,
} from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { ProvisionError, provisionOrg } from './provision-org'

const RESET_REDIRECT = 'http://localhost:5173/reset-password'
const uniqueEmail = () => `provision-${crypto.randomUUID()}@example.test`
const uniqueTag = () => `PT${crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`

afterAll(async () => {
	await pool.end()
})

describe('provisionOrg (cloud provisioning CLI core)', () => {
	it('creates the admin account + Org (admin is ADMIN, not Instance Manager) and returns an activation link', async () => {
		const email = uniqueEmail()
		const tag = uniqueTag()

		const result = await provisionOrg({
			adminEmail: email,
			adminName: 'Jane Doe',
			name: 'Nominal Org',
			tag,
			tier: 'FREE',
			resetRedirectTo: RESET_REDIRECT,
		})

		const [user] = await db.select().from(users).where(eq(users.email, email))
		expect(user?.id).toBe(result.adminUserId)
		// The account's own name is the admin's name, never the Organization's.
		expect(user?.name).toBe('Jane Doe')

		const [org] = await db
			.select()
			.from(organizations)
			.where(eq(organizations.id, result.organizationId))
		expect(org?.tag).toBe(tag)
		expect(org?.tier).toBe('FREE')
		expect(org?.name).toBe('Nominal Org')

		// The admin owns their Org…
		const [membership] = await db
			.select()
			.from(authMembers)
			.where(eq(authMembers.userId, result.adminUserId))
		expect(membership?.organizationRole).toBe('ADMIN')
		// …and is deliberately NOT an Instance Manager.
		const [im] = await db
			.select()
			.from(instanceManagers)
			.where(eq(instanceManagers.userId, result.adminUserId))
		expect(im).toBeUndefined()

		// Activation link captured (the exact one emailed), carrying the reset redirect.
		expect(result.resetUrl).toBeTruthy()
		expect(result.resetUrl).toContain(encodeURIComponent(RESET_REDIRECT))
	})

	it('rejects a taken tag cleanly, leaving no orphan account', async () => {
		const tag = uniqueTag()
		await provisionOrg({
			adminEmail: uniqueEmail(),
			adminName: 'First Admin',
			name: 'First',
			tag,
			tier: 'FREE',
			resetRedirectTo: RESET_REDIRECT,
		})

		const secondEmail = uniqueEmail()
		await expect(
			provisionOrg({
				adminEmail: secondEmail,
				adminName: 'Second Admin',
				name: 'Second',
				tag,
				tier: 'FREE',
				resetRedirectTo: RESET_REDIRECT,
			}),
		).rejects.toThrow(ProvisionError)

		const orphans = await db.select().from(users).where(eq(users.email, secondEmail))
		expect(orphans).toHaveLength(0)
	})

	it('from-waitlist prefills locale, stamps provisionedAt, refuses a second run without --force (and --force bypasses the stamp gate)', async () => {
		const email = uniqueEmail()
		await db.insert(waitlistSignups).values({ id: crypto.randomUUID(), email, locale: 'fr' })

		const result = await provisionOrg({
			adminEmail: email,
			adminName: 'Waitlist Admin',
			name: 'Waitlist Org',
			tag: uniqueTag(),
			tier: 'FREE',
			fromWaitlist: true,
			resetRedirectTo: RESET_REDIRECT,
		})
		expect(result.locale).toBe('fr')

		const [row] = await db.select().from(waitlistSignups).where(eq(waitlistSignups.email, email))
		expect(row?.provisionedAt).not.toBeNull()

		// Second run without --force → refused on the stamp.
		await expect(
			provisionOrg({
				adminEmail: email,
				adminName: 'Waitlist Admin 2',
				name: 'Waitlist Org 2',
				tag: uniqueTag(),
				tier: 'FREE',
				fromWaitlist: true,
				resetRedirectTo: RESET_REDIRECT,
			}),
		).rejects.toThrow(/already provisioned/i)

		// With --force it gets past the stamp gate — then stops at the now-existing
		// account (proving --force bypassed the stamp, not the safety pre-checks).
		await expect(
			provisionOrg({
				adminEmail: email,
				adminName: 'Waitlist Admin 3',
				name: 'Waitlist Org 3',
				tag: uniqueTag(),
				tier: 'FREE',
				fromWaitlist: true,
				force: true,
				resetRedirectTo: RESET_REDIRECT,
			}),
		).rejects.toThrow(/already exists/i)
	})

	it('rolls back the created account when Org provisioning fails (latent slug collision)', async () => {
		const tag = uniqueTag()
		// Seed ONLY a Better Auth org with this slug (no Faufil organizations row): the tag
		// pre-check passes, but createOrganization inside provisionOrganization then hits
		// the unique slug constraint mid-flight — the exact latent collision this guards against.
		await db
			.insert(authOrganizations)
			.values({ id: crypto.randomUUID(), name: 'Squatter', slug: tag, createdAt: new Date() })

		const email = uniqueEmail()
		await expect(
			provisionOrg({
				adminEmail: email,
				adminName: 'Doomed Admin',
				name: 'Doomed',
				tag,
				tier: 'FREE',
				resetRedirectTo: RESET_REDIRECT,
			}),
		).rejects.toThrow()

		const rows = await db.select().from(users).where(eq(users.email, email))
		expect(rows).toHaveLength(0)
	})

	it('rejects an invalid tier', async () => {
		await expect(
			provisionOrg({
				adminEmail: uniqueEmail(),
				adminName: 'Bad Tier Admin',
				name: 'Bad Tier',
				tag: uniqueTag(),
				// biome-ignore lint/suspicious/noExplicitAny: deliberately passing an invalid tier
				tier: 'GOLD' as any,
				resetRedirectTo: RESET_REDIRECT,
			}),
		).rejects.toThrow(/invalid tier/i)
	})
})
