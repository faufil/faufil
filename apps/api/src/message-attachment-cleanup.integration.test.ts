import { mkdir, mkdtemp, readdir, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { db, messageAttachments, pool } from '@faufil/db'
import type { Context } from '@faufil/shared'
import { setUpMessagingFixture } from '@faufil/shared/src/testing/messaging-fixture'
import { createCaller } from '@faufil/shared/src/testing/router-harness'
import sharp from 'sharp'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { app } from './index'
import { cleanUpMessageAttachments } from './message-attachment-cleanup'

afterAll(async () => {
	await pool.end()
})

type Fixture = Awaited<ReturnType<typeof setUpMessagingFixture>>

const HOUR_MS = 60 * 60 * 1000

let root: string
let attachments: string

beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), 'navis-attachment-cleanup-'))
	attachments = join(root, 'message-attachments')
	await mkdir(attachments)
})

afterEach(async () => {
	await rm(root, { recursive: true, force: true })
})

// A file on disk, written `ageMs` ago.
async function onDisk(dir: string, name: string, ageMs = 2 * HOUR_MS): Promise<void> {
	const path = join(dir, name)
	await writeFile(path, 'x')
	const at = new Date(Date.now() - ageMs)
	await utimes(path, at, at)
}

// A row as the upload route writes it, its two files on disk, then sent in a Message unless
// `sent: false`.
async function attachment(
	fixture: Fixture,
	options: {
		sent?: boolean
		createdAt?: Date
		ctx?: Context
		target?: { targetType: 'organization'; targetOrganizationId: string }
	} = {},
): Promise<string> {
	const id = crypto.randomUUID()
	const ctx = options.ctx ?? fixture.adminCtx
	const target = options.target ?? { targetType: 'operation' as const }
	await db.insert(messageAttachments).values({
		id,
		operationId: fixture.operation.id,
		uploaderId: ctx.session?.user.id,
		...target,
		mimeType: 'image/webp',
		size: 2,
		name: 'photo.jpg',
		createdAt: options.createdAt,
	})
	await onDisk(attachments, id)
	await onDisk(attachments, `${id}-thumbnail`)
	if (options.sent !== false) {
		await createCaller(ctx).message.send({
			operationId: fixture.operation.id,
			...target,
			attachmentIds: [id],
		})
	}
	return id
}

async function filesLeft(): Promise<string[]> {
	return (await readdir(attachments)).sort()
}

const clean = (now = new Date()) => cleanUpMessageAttachments({ uploadsDir: root, now })

describe('message attachment removal and disk cleanup', () => {
	it('a removed file and its thumbnail answer 404 at once, before any cleanup', async () => {
		const fixture = await setUpMessagingFixture()
		const id = crypto.randomUUID()
		const signIn = await app.request('/api/auth/sign-in/email', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
			body: JSON.stringify({
				email: fixture.adminCtx.session?.user.email,
				password: 'correct-horse-battery-staple',
			}),
		})
		const cookie = signIn.headers.get('set-cookie')?.split(';')[0] as string
		const png = await sharp({
			create: { width: 20, height: 20, channels: 3, background: { r: 0, g: 0, b: 200 } },
		})
			.png()
			.toBuffer()
		const form = new FormData()
		form.set('id', id)
		form.set('operationId', fixture.operation.id)
		form.set('targetType', 'operation')
		form.set('file', new File([new Uint8Array(png)], 'carte.png', { type: 'image/png' }))
		const uploaded = await app.request('/api/message-attachments', {
			method: 'POST',
			headers: { Cookie: cookie },
			body: form,
		})
		expect(uploaded.status).toBe(201)
		await createCaller(fixture.adminCtx).message.send({
			operationId: fixture.operation.id,
			targetType: 'operation',
			attachmentIds: [id],
		})
		const status = async (path: string) =>
			(await app.request(path, { headers: { Cookie: cookie } })).status
		expect(await status(`/api/message-attachments/${id}`)).toBe(200)

		await createCaller(fixture.adminCtx).message.removeAttachment({ attachmentId: id })

		expect(await status(`/api/message-attachments/${id}`)).toBe(404)
		expect(await status(`/api/message-attachments/${id}/thumbnail`)).toBe(404)
	})

	it('deletes the files of a removed attachment, keeps the others', async () => {
		const fixture = await setUpMessagingFixture()
		const kept = await attachment(fixture)
		const removed = await attachment(fixture)
		await createCaller(fixture.adminCtx).message.removeAttachment({ attachmentId: removed })

		await clean()

		expect(await filesLeft()).toEqual([kept, `${kept}-thumbnail`].sort())
	})

	it('leaves no file of a deleted Operation', async () => {
		const fixture = await setUpMessagingFixture()
		await attachment(fixture)
		await attachment(fixture, { sent: false })
		await createCaller(fixture.adminCtx).operation.delete({ id: fixture.operation.id })

		await clean()

		expect(await filesLeft()).toEqual([])
	})

	it('leaves no file of a deleted Organization: its Messages and its fil', async () => {
		const fixture = await setUpMessagingFixture()
		await attachment(fixture)
		await attachment(fixture, {
			target: { targetType: 'organization', targetOrganizationId: fixture.org.id },
		})
		await createCaller(fixture.adminCtx).organization.delete({ id: fixture.org.id })

		await clean()

		expect(await filesLeft()).toEqual([])
	})

	it('drops an upload never sent after 24 hours, not before', async () => {
		const fixture = await setUpMessagingFixture()
		const now = new Date()
		const stale = await attachment(fixture, {
			sent: false,
			createdAt: new Date(now.getTime() - 25 * HOUR_MS),
		})
		const recent = await attachment(fixture, {
			sent: false,
			createdAt: new Date(now.getTime() - 23 * HOUR_MS),
		})

		await clean(now)

		expect(await filesLeft()).toEqual([recent, `${recent}-thumbnail`].sort())
		const rows = await db.select({ id: messageAttachments.id }).from(messageAttachments)
		expect(rows.map((row) => row.id)).not.toContain(stale)
	})

	it('never deletes a file written less than an hour ago, nor a logo, an avatar or a layer', async () => {
		const young = crypto.randomUUID()
		const staged = `${crypto.randomUUID()}.${crypto.randomUUID()}.tmp`
		await onDisk(attachments, young, 10 * 60 * 1000)
		await onDisk(attachments, staged, 2 * HOUR_MS)
		// Logos and avatars sit at the root of the uploads directory, layers in their own folder.
		const logo = `${crypto.randomUUID()}.webp`
		await onDisk(root, logo)
		await mkdir(join(root, 'layers'))
		await onDisk(join(root, 'layers'), 'secteurs.geojson')

		await clean()

		expect(await filesLeft()).toEqual([young])
		expect(await readdir(root)).toEqual(expect.arrayContaining([logo, 'layers']))
		expect(await readdir(join(root, 'layers'))).toEqual(['secteurs.geojson'])
	})

	it('a disk error is logged and does not throw', async () => {
		await rm(attachments, { recursive: true })
		await writeFile(attachments, 'not a directory')
		const log = vi.fn()

		await expect(cleanUpMessageAttachments({ uploadsDir: root, log })).resolves.toEqual({
			deleted: 0,
		})
		expect(log).toHaveBeenCalledWith('[attachment-cleanup] pass failed', expect.anything())
	})
})
