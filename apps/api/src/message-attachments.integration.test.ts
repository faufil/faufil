import {
	count,
	db,
	eq,
	messageAttachments,
	operationMembers,
	operationOrganizations,
	operationPublicLinks,
	pool,
} from '@faufil/db'
import type { Context } from '@faufil/shared'
import { setUpMessagingFixture } from '@faufil/shared/src/testing/messaging-fixture'
import {
	createCaller,
	createOrganizationAs,
	defaultAssetTypeId,
	signUpAndAuthenticate,
} from '@faufil/shared/src/testing/router-harness'
import sharp from 'sharp'
import { afterAll, describe, expect, it } from 'vitest'

import { app } from './index'

afterAll(async () => {
	await pool.end()
})

type Fixture = Awaited<ReturnType<typeof setUpMessagingFixture>>
type Target =
	| { targetType: 'operation' }
	| { targetType: 'organization'; targetOrganizationId: string }
	| { targetType: 'team'; targetTeamId: string }
	| { targetType: 'asset'; targetAssetId: string }

// Every fixture user is created with this password by `signUpAndAuthenticate`.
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

async function redPng(): Promise<Buffer> {
	return sharp({
		create: { width: 40, height: 30, channels: 3, background: { r: 200, g: 0, b: 0 } },
	})
		.png()
		.toBuffer()
}

async function upload(
	cookie: string,
	fixture: Fixture,
	file: File,
	options: { id?: string; target?: Target } = {},
) {
	const form = new FormData()
	form.set('id', options.id ?? crypto.randomUUID())
	form.set('operationId', fixture.operation.id)
	for (const [key, value] of Object.entries(options.target ?? { targetType: 'operation' })) {
		form.set(key, value)
	}
	form.set('file', file)
	return app.request('/api/message-attachments', {
		method: 'POST',
		headers: { Cookie: cookie },
		body: form,
	})
}

// Uploads a PNG as the Admin and sends it in a Message to `target`.
async function sentImage(fixture: Fixture, target: Target): Promise<string> {
	const id = crypto.randomUUID()
	const res = await upload(
		await cookieOf(fixture.adminCtx),
		fixture,
		new File([new Uint8Array(await redPng())], 'carte.png', { type: 'image/png' }),
		{ id, target },
	)
	expect(res.status).toBe(201)
	await createCaller(fixture.adminCtx).message.send({
		operationId: fixture.operation.id,
		...target,
		attachmentIds: [id],
	})
	return id
}

async function statusOf(cookie: string, path: string): Promise<number> {
	return (await app.request(path, { headers: { Cookie: cookie } })).status
}

// A Membre crewing a second Moyen, in a second Équipe of the same Organization.
async function otherCrewMember(fixture: Fixture): Promise<Context> {
	const team = await createCaller(fixture.adminCtx).team.create({
		name: 'Bravo',
		operationId: fixture.operation.id,
		organizationId: fixture.org.id,
	})
	const statuses = await createCaller(fixture.adminCtx).assetStatus.list({
		operationId: fixture.operation.id,
	})
	const asset = await createCaller(fixture.adminCtx).asset.create({
		name: 'VSAV 2',
		assetTypeId: await defaultAssetTypeId(fixture.adminCtx, fixture.operation.id),
		organizationId: fixture.org.id,
		operationId: fixture.operation.id,
		teamId: team.id,
		statusId: statuses.find((status) => status.code === 'active')?.id as string,
	})
	const { userId, ctx } = await signUpAndAuthenticate()
	await db.insert(operationMembers).values({
		id: crypto.randomUUID(),
		operationId: fixture.operation.id,
		userId,
		organizationId: fixture.org.id,
		role: 'MEMBER',
	})
	await createCaller(fixture.adminCtx).assignment.assign({
		operationId: fixture.operation.id,
		userId,
		assetId: asset.id,
	})
	return ctx
}

// An Éditeur of a second Organization taking part in the Operation.
async function otherOrganizationEditor(fixture: Fixture): Promise<Context> {
	const otherOrg = await createOrganizationAs(fixture.adminCtx)
	await db.insert(operationOrganizations).values({
		id: crypto.randomUUID(),
		operationId: fixture.operation.id,
		organizationId: otherOrg.id,
	})
	const { userId, ctx } = await signUpAndAuthenticate()
	await db.insert(operationMembers).values({
		id: crypto.randomUUID(),
		operationId: fixture.operation.id,
		userId,
		organizationId: otherOrg.id,
		role: 'EDITOR',
	})
	return ctx
}

describe('message attachments over HTTP', () => {
	describe('reading: the audience of the Message, checked on every request', () => {
		it.each([
			['asset', (f: Fixture): Target => ({ targetType: 'asset', targetAssetId: f.asset.id })],
			['team', (f: Fixture): Target => ({ targetType: 'team', targetTeamId: f.team.id })],
		])(
			'a %s fil: its crew opens the file, another crew gets 404 on both URLs',
			async (_, toTarget) => {
				const fixture = await setUpMessagingFixture()
				const id = await sentImage(fixture, toTarget(fixture))
				const insider = await cookieOf(fixture.memberCtx)
				const outsider = await cookieOf(await otherCrewMember(fixture))

				expect(await statusOf(insider, `/api/message-attachments/${id}`)).toBe(200)
				expect(await statusOf(insider, `/api/message-attachments/${id}/thumbnail`)).toBe(200)
				expect(await statusOf(outsider, `/api/message-attachments/${id}`)).toBe(404)
				expect(await statusOf(outsider, `/api/message-attachments/${id}/thumbnail`)).toBe(404)
			},
		)

		it('an organization fil: another Organization gets 404 on both URLs', async () => {
			const fixture = await setUpMessagingFixture()
			const outsiderCtx = await otherOrganizationEditor(fixture)
			const id = await sentImage(fixture, {
				targetType: 'organization',
				targetOrganizationId: fixture.org.id,
			})
			const insider = await cookieOf(fixture.editorCtx)
			const outsider = await cookieOf(outsiderCtx)

			expect(await statusOf(insider, `/api/message-attachments/${id}`)).toBe(200)
			expect(await statusOf(outsider, `/api/message-attachments/${id}`)).toBe(404)
			expect(await statusOf(outsider, `/api/message-attachments/${id}/thumbnail`)).toBe(404)
		})

		it('the public-link visitor opens no file, even in "Tous"', async () => {
			const fixture = await setUpMessagingFixture()
			const id = await sentImage(fixture, { targetType: 'operation' })
			const { userId, ctx } = await signUpAndAuthenticate()
			await db.insert(operationMembers).values({
				id: crypto.randomUUID(),
				operationId: fixture.operation.id,
				userId,
				organizationId: fixture.org.id,
				role: 'OBSERVER',
			})
			await db.insert(operationPublicLinks).values({
				id: crypto.randomUUID(),
				operationId: fixture.operation.id,
				label: 'Prospect',
				secretHash: crypto.randomUUID(),
				serviceUserId: userId,
				operationType: 'REAL',
			})
			const visitor = await cookieOf(ctx)

			expect(await statusOf(visitor, `/api/message-attachments/${id}`)).toBe(404)
			expect(await statusOf(visitor, `/api/message-attachments/${id}/thumbnail`)).toBe(404)
		})

		it('a file not yet sent is readable by its uploader only; no session gets 401', async () => {
			const fixture = await setUpMessagingFixture()
			const admin = await cookieOf(fixture.adminCtx)
			const res = await upload(
				admin,
				fixture,
				new File([new Uint8Array(await redPng())], 'carte.png', { type: 'image/png' }),
			)
			const { id } = (await res.json()) as { id: string }

			expect(await statusOf(admin, `/api/message-attachments/${id}`)).toBe(200)
			expect(
				await statusOf(await cookieOf(fixture.memberCtx), `/api/message-attachments/${id}`),
			).toBe(404)
			expect((await app.request(`/api/message-attachments/${id}`)).status).toBe(401)
		})
	})

	describe('upload', () => {
		it('a photo with GPS in its EXIF comes out with no metadata at all', async () => {
			const fixture = await setUpMessagingFixture()
			const admin = await cookieOf(fixture.adminCtx)
			const jpeg = await sharp({
				create: { width: 64, height: 48, channels: 3, background: { r: 0, g: 90, b: 200 } },
			})
				.jpeg()
				.withExif({
					IFD0: { Make: 'Faufil Test Camera' },
					IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '45/1 10/1 30/1' },
				})
				.toBuffer()
			expect((await sharp(jpeg).metadata()).exif).toBeDefined()

			const res = await upload(
				admin,
				fixture,
				new File([new Uint8Array(jpeg)], 'pont.jpg', { type: 'image/jpeg' }),
			)
			expect(res.status).toBe(201)
			const body = (await res.json()) as { id: string; mimeType: string; width: number }
			expect(body).toMatchObject({ mimeType: 'image/webp', width: 64, name: 'pont.jpg' })

			for (const path of [
				`/api/message-attachments/${body.id}`,
				`/api/message-attachments/${body.id}/thumbnail`,
			]) {
				const served = await app.request(path, { headers: { Cookie: admin } })
				expect(served.headers.get('content-type')).toBe('image/webp')
				const metadata = await sharp(Buffer.from(await served.arrayBuffer())).metadata()
				expect(metadata.exif).toBeUndefined()
				expect(metadata.xmp).toBeUndefined()
				expect(metadata.icc).toBeUndefined()
			}
		})

		it('a PDF is kept as received, served as a download with nosniff', async () => {
			const fixture = await setUpMessagingFixture()
			const admin = await cookieOf(fixture.adminCtx)
			const pdf = Buffer.from('%PDF-1.4\n%%EOF\n')

			const res = await upload(
				admin,
				fixture,
				new File([new Uint8Array(pdf)], 'plan été.pdf', { type: 'application/pdf' }),
			)
			const { id } = (await res.json()) as { id: string }
			const served = await app.request(`/api/message-attachments/${id}`, {
				headers: { Cookie: admin },
			})

			expect(served.status).toBe(200)
			expect(Buffer.from(await served.arrayBuffer()).equals(pdf)).toBe(true)
			expect(served.headers.get('content-disposition')).toMatch(/^attachment;/)
			expect(served.headers.get('content-disposition')).toContain(
				"filename*=UTF-8''plan%20%C3%A9t%C3%A9.pdf",
			)
			expect(served.headers.get('x-content-type-options')).toBe('nosniff')
		})

		it.each([
			[
				'a ".pdf" that is not one',
				'faux.pdf',
				'application/pdf',
				Buffer.from('hello'),
				'UNREADABLE_FILE',
			],
			[
				'an unreadable image',
				'casse.png',
				'image/png',
				Buffer.concat([
					Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
					Buffer.alloc(64, 7),
				]),
				'UNREADABLE_FILE',
			],
			[
				'a PDF announced as an image',
				'x.png',
				'image/png',
				Buffer.from('%PDF-1.4\n'),
				'UNREADABLE_FILE',
			],
			['a text file', 'note.txt', 'text/plain', Buffer.from('hello'), 'UNSUPPORTED_FILE_TYPE'],
			[
				'a file over 10 MB',
				'gros.pdf',
				'application/pdf',
				Buffer.alloc(10 * 1024 * 1024 + 1, 0x25),
				'FILE_TOO_LARGE',
			],
		])('refuses %s with its code', async (_, name, type, bytes, code) => {
			const fixture = await setUpMessagingFixture()
			const res = await upload(
				await cookieOf(fixture.adminCtx),
				fixture,
				new File([new Uint8Array(bytes)], name, { type }),
			)

			expect(res.status).toBeGreaterThanOrEqual(400)
			expect(await res.json()).toEqual({ error: code })
		})

		it('the same file sent twice is stored once; the same id from someone else is refused', async () => {
			const fixture = await setUpMessagingFixture()
			const id = crypto.randomUUID()
			const file = new File([new Uint8Array(await redPng())], 'carte.png', { type: 'image/png' })

			const first = await upload(await cookieOf(fixture.adminCtx), fixture, file, { id })
			const second = await upload(await cookieOf(fixture.adminCtx), fixture, file, { id })
			const stranger = await upload(await cookieOf(fixture.memberCtx), fixture, file, { id })

			expect(first.status).toBe(201)
			expect(second.status).toBe(200)
			expect(await second.json()).toEqual(await first.json())
			expect(stranger.status).toBe(409)
			const otherFil = await upload(await cookieOf(fixture.adminCtx), fixture, file, {
				id,
				target: { targetType: 'asset', targetAssetId: fixture.asset.id },
			})
			expect(otherFil.status).toBe(409)
			const [row] = await db
				.select({ n: count() })
				.from(messageAttachments)
				.where(eq(messageAttachments.id, id))
			expect(row?.n).toBe(1)
		})

		it('refuses a fil the uploader cannot write into', async () => {
			const fixture = await setUpMessagingFixture()
			const res = await upload(
				await cookieOf(fixture.editorCtx),
				fixture,
				new File([new Uint8Array(await redPng())], 'carte.png', { type: 'image/png' }),
				{ target: { targetType: 'operation' } },
			)

			expect(res.status).toBe(403)
		})
	})
})
