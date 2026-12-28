// « Storage usage and trial limit » — the routes that store files, against the
// real database: what a trial may still add, and what always goes through.
import {
	db,
	eq,
	layerLinks,
	layers,
	mapLayers,
	messageAttachments,
	operationMembers,
	operationOrganizations,
	organizations,
	pool,
} from '@faufil/db'
import { MESSAGE_ATTACHMENT_ERROR, TRIAL_MAX_STORAGE_BYTES, generateId } from '@faufil/domain'
import { type Context, organizationStorageUsage } from '@faufil/shared'
import { setUpMessagingFixture } from '@faufil/shared/src/testing/messaging-fixture'
import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '@faufil/shared/src/testing/router-harness'
import sharp from 'sharp'
import { afterAll, describe, expect, it } from 'vitest'

import { app } from './index'

afterAll(async () => {
	await pool.end()
})

type Fixture = Awaited<ReturnType<typeof setUpMessagingFixture>>

async function cookieOf(ctx: Context): Promise<string> {
	const res = await app.request('/api/auth/sign-in/email', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
		body: JSON.stringify({
			email: ctx.session?.user.email,
			password: 'correct-horse-battery-staple',
		}),
	})
	const setCookie = res.headers.get('set-cookie')
	if (!setCookie) throw new Error('sign-in did not set a session cookie')
	return setCookie.split(';')[0] as string
}

// A PDF is stored as received: its size on disk is exactly `bytes`.
function pdf(bytes: number): File {
	const data = new Uint8Array(bytes).fill(0x20)
	data.set(new TextEncoder().encode('%PDF-1.4\n'))
	return new File([data], 'note.pdf', { type: 'application/pdf' })
}

async function uploadFile(cookie: string, operationId: string, file: File) {
	const form = new FormData()
	form.set('id', crypto.randomUUID())
	form.set('operationId', operationId)
	form.set('targetType', 'operation')
	form.set('file', file)
	return app.request('/api/message-attachments', {
		method: 'POST',
		headers: { Cookie: cookie },
		body: form,
	})
}

async function trialFixture(): Promise<Fixture & { cookie: string }> {
	const fixture = await setUpMessagingFixture()
	await db.update(organizations).set({ tier: 'TRIAL' }).where(eq(organizations.id, fixture.org.id))
	return { ...fixture, cookie: await cookieOf(fixture.adminCtx) }
}

// A Calque lié of `bytes` in the Operation, standing for whatever already fills the space.
async function fill(operationId: string, bytes: number): Promise<string> {
	const layerId = generateId()
	await db.insert(layers).values({ id: layerId, operationId, name: 'Cadastre' })
	await db.insert(layerLinks).values({
		layerId,
		operationId,
		sourceKind: 'file',
		sourceFormat: 'geojson',
		sizeBytes: bytes,
		status: 'ready',
	})
	return layerId
}

describe('trial storage limit on Message files', () => {
	it('lets a file that fits exactly through, and refuses one byte more', async () => {
		const fixture = await trialFixture()
		await fill(fixture.operation.id, TRIAL_MAX_STORAGE_BYTES - 1000)

		const over = await uploadFile(fixture.cookie, fixture.operation.id, pdf(1001))
		expect(over.status).toBe(413)
		expect(await over.json()).toEqual({
			error: MESSAGE_ATTACHMENT_ERROR.storageLimit,
			remainingBytes: 1000,
			requestedBytes: 1001,
		})
		expect(
			await db
				.select()
				.from(messageAttachments)
				.where(eq(messageAttachments.operationId, fixture.operation.id)),
		).toHaveLength(0)

		expect((await uploadFile(fixture.cookie, fixture.operation.id, pdf(1000))).status).toBe(201)
		const usage = await organizationStorageUsage(fixture.org.id)
		expect(usage).toMatchObject({ totalBytes: TRIAL_MAX_STORAGE_BYTES, filesBytes: 1000 })
	})

	it('never lets two uploads at the same time past the limit together', async () => {
		const fixture = await trialFixture()
		await fill(fixture.operation.id, TRIAL_MAX_STORAGE_BYTES - 1500)
		const statuses = await Promise.all(
			[0, 1].map(
				async () => (await uploadFile(fixture.cookie, fixture.operation.id, pdf(1000))).status,
			),
		)
		expect(statuses.sort()).toEqual([201, 413])
	})

	it('frees the space at once when a file is removed or a Calque deleted', async () => {
		const fixture = await trialFixture()
		const layerId = await fill(fixture.operation.id, TRIAL_MAX_STORAGE_BYTES - 1000)
		const first = await uploadFile(fixture.cookie, fixture.operation.id, pdf(1000))
		expect(first.status).toBe(201)
		const { id } = (await first.json()) as { id: string }
		await createCaller(fixture.adminCtx).message.send({
			operationId: fixture.operation.id,
			targetType: 'operation',
			attachmentIds: [id],
		})
		expect((await uploadFile(fixture.cookie, fixture.operation.id, pdf(1000))).status).toBe(413)

		await createCaller(fixture.adminCtx).message.removeAttachment({ attachmentId: id })
		expect((await uploadFile(fixture.cookie, fixture.operation.id, pdf(1000))).status).toBe(201)
		expect((await uploadFile(fixture.cookie, fixture.operation.id, pdf(1000))).status).toBe(413)

		await createCaller(fixture.adminCtx).layer.delete({ id: layerId })
		expect((await uploadFile(fixture.cookie, fixture.operation.id, pdf(1000))).status).toBe(201)
	})

	it('still lets a text Message, a position and an SOS through when the trial is full', async () => {
		const fixture = await trialFixture()
		await createCaller(fixture.adminCtx).operation.update({
			id: fixture.operation.id,
			status: 'ACTIVE',
		})
		await fill(fixture.operation.id, TRIAL_MAX_STORAGE_BYTES + 5000)
		expect((await uploadFile(fixture.cookie, fixture.operation.id, pdf(100))).status).toBe(413)

		const member = createCaller(fixture.memberCtx)
		await member.message.send({
			operationId: fixture.operation.id,
			targetType: 'operation',
			text: 'Arrivés sur place',
		})
		await member.position.report({
			operationId: fixture.operation.id,
			lat: 48.85,
			lon: 2.35,
			accuracy: 10,
			capturedAt: new Date(),
		})
		await expect(
			member.alert.raiseSos({ operationId: fixture.operation.id }),
		).resolves.toBeDefined()
	})
})

describe('who pays: the Organisation that owns the Operation', () => {
	// An Operation of `ownerTier`, and an Admin of a second Organisation of `guestTier` invited
	// into it with its own Operation full.
	async function invited(ownerTier: 'TRIAL' | 'FREE', guestTier: 'TRIAL' | 'FREE') {
		const fixture = await setUpMessagingFixture()
		await db
			.update(organizations)
			.set({ tier: ownerTier })
			.where(eq(organizations.id, fixture.org.id))
		const { userId: guestId, ctx: guestCtx } = await signUpAndAuthenticate()
		const guestOrg = await createOrganizationAs(guestCtx)
		await db.update(organizations).set({ tier: guestTier }).where(eq(organizations.id, guestOrg.id))
		const guestOperation = await createCaller(guestCtx).operation.create({
			name: 'Exercice invité',
			owningOrganizationId: guestOrg.id,
			type: 'REAL',
		})
		await fill(guestOperation.id, TRIAL_MAX_STORAGE_BYTES)
		await db.insert(operationOrganizations).values({
			id: generateId(),
			operationId: fixture.operation.id,
			organizationId: guestOrg.id,
		})
		await db.insert(operationMembers).values({
			id: generateId(),
			operationId: fixture.operation.id,
			userId: guestId,
			organizationId: guestOrg.id,
			role: 'ADMIN',
		})
		return { fixture, guestCookie: await cookieOf(guestCtx) }
	}

	it('does not limit a trial Organisation invited into a FREE one’s Operation', async () => {
		const { fixture, guestCookie } = await invited('FREE', 'TRIAL')
		await fill(fixture.operation.id, TRIAL_MAX_STORAGE_BYTES * 2)
		expect((await uploadFile(guestCookie, fixture.operation.id, pdf(1000))).status).toBe(201)
	})

	it('limits a FREE Organisation invited into a trial’s Operation', async () => {
		const { fixture, guestCookie } = await invited('TRIAL', 'FREE')
		await fill(fixture.operation.id, TRIAL_MAX_STORAGE_BYTES)
		expect((await uploadFile(guestCookie, fixture.operation.id, pdf(1000))).status).toBe(413)
	})

	it('lifts the limit as soon as the Organisation leaves the trial', async () => {
		const fixture = await trialFixture()
		await fill(fixture.operation.id, TRIAL_MAX_STORAGE_BYTES)
		expect((await uploadFile(fixture.cookie, fixture.operation.id, pdf(1000))).status).toBe(413)
		await db.update(organizations).set({ tier: 'PAID' }).where(eq(organizations.id, fixture.org.id))
		expect((await uploadFile(fixture.cookie, fixture.operation.id, pdf(1000))).status).toBe(201)
	})
})

describe('trial storage limit on Images calées', () => {
	async function placeImage(cookie: string, operationId: string, png: Buffer) {
		const form = new FormData()
		form.set('operationId', operationId)
		form.set('name', 'Plan du site')
		form.set(
			'corners',
			JSON.stringify([
				[2.3, 48.9],
				[2.4, 48.9],
				[2.4, 48.8],
				[2.3, 48.8],
			]),
		)
		form.set('opacity', '80')
		form.set('file', new File([new Uint8Array(png)], 'plan.png', { type: 'image/png' }))
		return app.request('/api/layer-images', {
			method: 'POST',
			headers: { Cookie: cookie },
			body: form,
		})
	}

	it('stores the size of the image and counts it, then refuses the next past the limit', async () => {
		const fixture = await trialFixture()
		const png = await sharp({
			create: { width: 64, height: 64, channels: 3, background: { r: 0, g: 90, b: 200 } },
		})
			.png()
			.toBuffer()

		const placed = await placeImage(fixture.cookie, fixture.operation.id, png)
		expect(placed.status).toBe(201)
		const { id } = (await placed.json()) as { id: string }
		const [row] = await db.select().from(mapLayers).where(eq(mapLayers.id, id))
		expect(row?.imageSizeBytes).toBeGreaterThan(0)
		expect((await organizationStorageUsage(fixture.org.id)).layersBytes).toBe(row?.imageSizeBytes)

		await fill(fixture.operation.id, TRIAL_MAX_STORAGE_BYTES - (row?.imageSizeBytes ?? 0))
		const refused = await placeImage(fixture.cookie, fixture.operation.id, png)
		expect(refused.status).toBe(413)
		expect(await refused.json()).toMatchObject({ error: 'storage-limit', remainingBytes: 0 })
	})
})
