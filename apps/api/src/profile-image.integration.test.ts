// `users.image` takes only our own uploads, the upload route lets a phone cache
// the file for good, and the hourly pass deletes the avatars and logos nobody names any more.
import { mkdir, mkdtemp, readdir, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { auth, db, eq, organizations, pool, users } from '@faufil/db'
import { serverConfig } from '@faufil/domain'
import {
	createOrganizationAs,
	signUpAndAuthenticate,
} from '@faufil/shared/src/testing/router-harness'
import sharp from 'sharp'
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest'

import { app } from './index'
import { cleanUpProfileImages } from './profile-image-cleanup'

afterAll(async () => {
	await pool.end()
})

const ORIGIN = 'http://localhost:5173'
const HOUR_MS = 60 * 60 * 1000

async function signIn(): Promise<{ userId: string; cookie: string }> {
	const email = `profile-image-${crypto.randomUUID()}@example.test`
	const password = 'correct-horse-battery-staple'
	const { user } = await auth.api.signUpEmail({ body: { email, password, name: 'Photo Test' } })
	const res = await app.request('/api/auth/sign-in/email', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
		body: JSON.stringify({ email, password }),
	})
	const setCookie = res.headers.get('set-cookie')
	if (!setCookie) throw new Error('sign-in did not set a session cookie')
	return { userId: user.id, cookie: setCookie.split(';')[0] as string }
}

async function upload(cookie: string): Promise<string> {
	const png = await sharp({
		create: { width: 8, height: 8, channels: 3, background: { r: 0, g: 128, b: 255 } },
	})
		.png()
		.toBuffer()
	const form = new FormData()
	form.set('file', new File([png], 'photo.png', { type: 'image/png' }))
	const res = await app.request('/api/uploads', {
		method: 'POST',
		headers: { Cookie: cookie },
		body: form,
	})
	return ((await res.json()) as { url: string }).url
}

async function updateImage(cookie: string, image: string | null): Promise<Response> {
	return app.request('/api/auth/update-user', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Origin: ORIGIN, Cookie: cookie },
		body: JSON.stringify({ image }),
	})
}

async function storedImage(userId: string): Promise<string | null> {
	const [row] = await db.select({ image: users.image }).from(users).where(eq(users.id, userId))
	return row?.image ?? null
}

describe('users.image accepts only our own uploads', () => {
	it('refuses an outside address and keeps the stored value', async () => {
		const { userId, cookie } = await signIn()
		const res = await updateImage(cookie, 'https://exemple.org/a.png')
		expect(res.status).toBe(400)
		expect(await storedImage(userId)).toBeNull()
	})

	it('accepts an address returned by POST /api/uploads, then null', async () => {
		const { userId, cookie } = await signIn()
		const url = await upload(cookie)

		expect((await updateImage(cookie, url)).status).toBe(200)
		expect(await storedImage(userId)).toBe(url)

		expect((await updateImage(cookie, null)).status).toBe(200)
		expect(await storedImage(userId)).toBeNull()
	})

	it('refuses an outside address at account creation', async () => {
		const email = `profile-image-${crypto.randomUUID()}@example.test`
		await expect(
			auth.api.signUpEmail({
				body: {
					email,
					password: 'correct-horse-battery-staple',
					name: 'Photo Test',
					image: 'https://exemple.org/a.png',
				},
			}),
		).rejects.toThrow()
		expect(await db.select().from(users).where(eq(users.email, email))).toEqual([])
	})
})

describe('GET /api/uploads/files/:filename', () => {
	it('lets the client cache the file for good: a new upload gets a new name', async () => {
		const { cookie } = await signIn()
		const url = await upload(cookie)
		const res = await app.request(new URL(url).pathname, { headers: { Cookie: cookie } })
		expect(res.status).toBe(200)
		expect(res.headers.get('cache-control')).toBe('private, max-age=31536000, immutable')
	})
})

describe('cleanUpProfileImages', () => {
	let root: string

	beforeEach(async () => {
		root = await mkdtemp(join(tmpdir(), 'navis-profile-image-cleanup-'))
	})

	afterEach(async () => {
		await rm(root, { recursive: true, force: true })
	})

	async function onDisk(name: string, ageMs = 25 * HOUR_MS, dir = root): Promise<string> {
		const path = join(dir, name)
		await writeFile(path, 'x')
		const at = new Date(Date.now() - ageMs)
		await utimes(path, at, at)
		return name
	}

	const fileName = () => `${crypto.randomUUID()}.webp`
	const addressOf = (name: string) => `${serverConfig().apiBaseUrl}/api/uploads/files/${name}`

	it('deletes the replaced, orphaned and never-saved files, keeps everything in use', async () => {
		// A replaced photo: the account now names another file.
		const { userId } = await signIn()
		const replaced = await onDisk(fileName())
		const current = await onDisk(fileName())
		await db
			.update(users)
			.set({ image: addressOf(current) })
			.where(eq(users.id, userId))
		// A deleted account: its photo is named by nobody.
		const deleted = await signIn()
		const orphan = await onDisk(fileName())
		await db
			.update(users)
			.set({ image: addressOf(orphan) })
			.where(eq(users.id, deleted.userId))
		await db.delete(users).where(eq(users.id, deleted.userId))
		// An upload never saved.
		const neverSaved = await onDisk(fileName())
		// An Organization logo in use, named under an older API address.
		const logo = await onDisk(fileName())
		const { ctx } = await signUpAndAuthenticate()
		const organization = await createOrganizationAs(ctx)
		await db
			.update(organizations)
			.set({ logoUrl: `https://ancienne.example/api/uploads/files/${logo}` })
			.where(eq(organizations.id, organization.id))
		// Too recent to judge, and sub-folders that are not ours.
		const recent = await onDisk(fileName(), 2 * HOUR_MS)
		await mkdir(join(root, 'message-attachments'))
		await mkdir(join(root, 'layer-images'))
		const attachment = await onDisk(fileName(), 25 * HOUR_MS, join(root, 'message-attachments'))
		const layer = await onDisk(fileName(), 25 * HOUR_MS, join(root, 'layer-images'))

		const { deleted: count } = await cleanUpProfileImages({ uploadsDir: root })
		expect(count).toBe(3)

		const left = await readdir(root)
		expect(left).not.toContain(replaced)
		expect(left).not.toContain(orphan)
		expect(left).not.toContain(neverSaved)
		expect(left).toEqual(
			expect.arrayContaining([current, logo, recent, 'message-attachments', 'layer-images']),
		)
		expect(await readdir(join(root, 'message-attachments'))).toEqual([attachment])
		expect(await readdir(join(root, 'layer-images'))).toEqual([layer])
	})

	it('deletes nothing when the database cannot be read', async () => {
		const orphan = await onDisk(fileName())
		const errors: string[] = []

		const { deleted } = await cleanUpProfileImages({
			uploadsDir: root,
			loadReferences: () => Promise.reject(new Error('connection lost')),
			log: (message) => errors.push(message),
		})

		expect(deleted).toBe(0)
		expect(await readdir(root)).toEqual([orphan])
		expect(errors).toEqual(['[profile-image-cleanup] pass failed'])
	})
})
