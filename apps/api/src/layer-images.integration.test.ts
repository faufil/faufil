import { mkdtemp, readdir, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { db, eq, mapLayers, operationMembers, pool } from '@faufil/db'
import type { ImageCorners } from '@faufil/domain'
import type { Context } from '@faufil/shared'
import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '@faufil/shared/src/testing/router-harness'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { app } from './index'
import { cleanUpLayerImages } from './layer-image-files'
import { createLayerImageRoutes } from './layer-images'

const CORNERS: ImageCorners = [
	[4.9, 45.82],
	[4.98, 45.82],
	[4.98, 45.78],
	[4.9, 45.78],
]

let work: string
let routes: ReturnType<typeof createLayerImageRoutes>
let adminCtx: Context
let operationId: string

async function cookieOf(ctx: Context): Promise<string> {
	const res = await app.request('/api/auth/sign-in/email', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
		body: JSON.stringify({
			email: ctx.session?.user.email,
			password: 'correct-horse-battery-staple',
		}),
	})
	return (res.headers.get('set-cookie') ?? '').split(';')[0] as string
}

// A JPEG carrying GPS coordinates in its EXIF, like a phone photo.
async function photoWithGps(): Promise<Buffer> {
	return sharp({ create: { width: 64, height: 48, channels: 3, background: '#887755' } })
		.jpeg()
		.withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '45/1 49/1 0/1' } })
		.toBuffer()
}

function upload(cookie: string, file: File, fields: Record<string, string> = {}) {
	const form = new FormData()
	form.set('operationId', operationId)
	form.set('name', 'Plan du parc')
	form.set('parentLayerId', '')
	form.set('corners', JSON.stringify(CORNERS))
	form.set('opacity', '55')
	for (const [key, value] of Object.entries(fields)) form.set(key, value)
	form.set('file', file)
	return routes.request('/', { method: 'POST', headers: { Cookie: cookie }, body: form })
}

async function memberCookie(role: 'MEMBER' | 'OBSERVER'): Promise<string> {
	const { userId, ctx } = await signUpAndAuthenticate()
	await db.insert(operationMembers).values({
		id: crypto.randomUUID(),
		operationId,
		userId,
		organizationId: null,
		role,
	})
	return cookieOf(ctx)
}

beforeAll(async () => {
	work = await mkdtemp(join(tmpdir(), 'layer-images-'))
	routes = createLayerImageRoutes(work)
	adminCtx = (await signUpAndAuthenticate()).ctx
	const org = await createOrganizationAs(adminCtx)
	const operation = await createCaller(adminCtx).operation.create({
		name: 'Image calée',
		owningOrganizationId: org.id,
		type: 'REAL',
	})
	operationId = operation.id
})

afterAll(async () => {
	await rm(work, { recursive: true, force: true })
	await pool.end()
})

describe('POST /api/layer-images', () => {
	it('stores the image without its EXIF and puts it in the tree at its corners', async () => {
		const photo = await photoWithGps()
		expect((await sharp(photo).metadata()).exif).toBeDefined()
		const res = await upload(
			await cookieOf(adminCtx),
			new File([new Uint8Array(photo)], 'plan.jpg', { type: 'image/jpeg' }),
		)
		expect(res.status).toBe(201)
		const { id, width, height } = (await res.json()) as {
			id: string
			width: number
			height: number
		}
		expect([width, height]).toEqual([64, 48])

		const tree = await createCaller(adminCtx).layer.tree({ operationId })
		const source = tree.sources.find((row) => row.id === id)
		expect(source).toMatchObject({
			kind: 'image',
			name: 'Plan du parc',
			sourceLabel: 'plan.jpg',
			layerId: null,
			defaultOpacity: 55,
			imageCorners: CORNERS,
		})

		const served = await routes.request(`/files/${id}`, {
			headers: { Cookie: await memberCookie('OBSERVER') },
		})
		expect(served.status).toBe(200)
		expect(served.headers.get('content-type')).toBe('image/jpeg')
		const meta = await sharp(Buffer.from(await served.arrayBuffer())).metadata()
		expect(meta.exif).toBeUndefined()
	})

	it('refuses a file that is not an image, and writes nothing', async () => {
		const before = await db.select().from(mapLayers).where(eq(mapLayers.operationId, operationId))
		const res = await upload(
			await cookieOf(adminCtx),
			new File(['{"type":"FeatureCollection"}'], 'faux.png', { type: 'image/png' }),
		)
		expect(res.status).toBe(422)
		expect(await res.json()).toEqual({ error: 'not-an-image' })
		const after = await db.select().from(mapLayers).where(eq(mapLayers.operationId, operationId))
		expect(after).toHaveLength(before.length)
	})

	it('refuses a GIF, even a real one', async () => {
		const gif = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#fff' } })
			.gif()
			.toBuffer()
		const res = await upload(
			await cookieOf(adminCtx),
			new File([new Uint8Array(gif)], 'a.gif', { type: 'image/gif' }),
		)
		expect(res.status).toBe(422)
	})

	it('lets only Admin and Éditeur upload', async () => {
		const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#fff' } })
			.png()
			.toBuffer()
		const res = await upload(
			await memberCookie('MEMBER'),
			new File([new Uint8Array(png)], 'a.png', { type: 'image/png' }),
		)
		expect(res.status).toBe(403)
	})
})

describe('GET /api/layer-images/files/:id', () => {
	it('answers 404 to a user outside the Operation, and 401 without a session', async () => {
		const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#fff' } })
			.png()
			.toBuffer()
		const res = await upload(
			await cookieOf(adminCtx),
			new File([new Uint8Array(png)], 'a.png', { type: 'image/png' }),
		)
		const { id } = (await res.json()) as { id: string }
		const outsider = await cookieOf((await signUpAndAuthenticate()).ctx)
		expect((await routes.request(`/files/${id}`, { headers: { Cookie: outsider } })).status).toBe(
			404,
		)
		expect((await routes.request(`/files/${id}`)).status).toBe(401)
	})
})

describe('layer.placeImage', () => {
	it('moves the corners and keeps the file', async () => {
		const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#fff' } })
			.png()
			.toBuffer()
		const res = await upload(
			await cookieOf(adminCtx),
			new File([new Uint8Array(png)], 'a.png', { type: 'image/png' }),
		)
		const { id } = (await res.json()) as { id: string }
		const moved: ImageCorners = [
			[5, 46],
			[5.1, 46],
			[5.1, 45.9],
			[5, 45.9],
		]
		await createCaller(adminCtx).layer.placeImage({ id, corners: moved, opacity: 80 })
		const [row] = await db.select().from(mapLayers).where(eq(mapLayers.id, id))
		expect(row?.imageCorners).toEqual(moved)
		expect(row?.defaultOpacity).toBe(80)
	})
})

describe('cleanUpLayerImages', () => {
	it('deletes an old file no row points at, and keeps the others', async () => {
		const dir = join(work, 'cleanup')
		const uploads = join(dir, 'uploads')
		const images = join(uploads, 'layer-images')
		await rm(dir, { recursive: true, force: true })
		const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#fff' } })
			.png()
			.toBuffer()
		const kept = await createLayerImageRoutes(images).request('/', {
			method: 'POST',
			headers: { Cookie: await cookieOf(adminCtx) },
			body: (() => {
				const form = new FormData()
				form.set('operationId', operationId)
				form.set('name', 'Gardée')
				form.set('parentLayerId', '')
				form.set('corners', JSON.stringify(CORNERS))
				form.set('opacity', '100')
				form.set('file', new File([new Uint8Array(png)], 'a.png', { type: 'image/png' }))
				return form
			})(),
		})
		const { id } = (await kept.json()) as { id: string }
		const orphan = join(images, `${crypto.randomUUID()}.png`)
		await writeFile(orphan, png)
		const old = new Date(Date.now() - 2 * 60 * 60 * 1000)
		for (const name of await readdir(images)) await utimes(join(images, name), old, old)

		expect(await cleanUpLayerImages({ uploadsDir: uploads })).toEqual({ deleted: 1 })
		expect(await readdir(images)).toEqual([`${id}.png`])
	})
})
