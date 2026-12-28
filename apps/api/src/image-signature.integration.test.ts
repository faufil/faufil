// An uploaded image is checked by its first bytes before sharp opens it. sharp also
// reads SVG, whose decoder had a known flaw, so an SVG announced as a PNG must never reach it.
import { pool } from '@faufil/db'
import sharp from 'sharp'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { app } from './index'
import { processLayerImage } from './layer-image-files'
import { signUp } from './mcp-test-helpers'

// The real sharp behind a spy.
vi.mock('sharp', async (importOriginal) => {
	const actual = await importOriginal<typeof import('sharp')>()
	return { default: vi.fn(actual.default) }
})

const SVG =
	'<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8"/></svg>'

beforeEach(() => {
	vi.mocked(sharp).mockClear()
})

afterAll(async () => {
	await pool.end()
})

describe('an SVG announced as a PNG', () => {
	it('is refused by POST /api/uploads without reaching sharp', async () => {
		const { cookie } = await signUp()
		const formData = new FormData()
		formData.set('file', new File([SVG], 'avatar.png', { type: 'image/png' }))

		const res = await app.request('/api/uploads', {
			method: 'POST',
			headers: { Cookie: cookie },
			body: formData,
		})

		expect(res.status).toBe(400)
		expect(await res.json()).toEqual({ error: 'UNSUPPORTED_FILE_TYPE' })
		expect(sharp).not.toHaveBeenCalled()
	})

	it('is refused as an Image calée without reaching sharp', async () => {
		expect(await processLayerImage(new TextEncoder().encode(SVG))).toBe('not-an-image')
		expect(sharp).not.toHaveBeenCalled()
	})

	it('a real PNG still goes through', async () => {
		const actual = await vi.importActual<typeof import('sharp')>('sharp')
		const png = await actual
			.default({ create: { width: 4, height: 4, channels: 3, background: '#fff' } })
			.png()
			.toBuffer()
		const processed = await processLayerImage(new Uint8Array(png))
		expect(processed).toMatchObject({ extension: 'png', width: 4, height: 4 })
		expect(sharp).toHaveBeenCalled()
	})
})
