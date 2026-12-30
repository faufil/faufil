import { buildBasemapOptions } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import { basemapThumbnail } from './basemap-thumbnails'

describe('basemapThumbnail', () => {
	it('gives every basemap its own picture', () => {
		const ids = buildBasemapOptions('workspace.map').map((option) => option.id)
		const pictures = ids.map((id) => basemapThumbnail(id))
		for (const picture of pictures) expect(picture).toMatch(/\.jpg$/)
		expect(new Set(pictures).size).toBe(ids.length)
	})
})
