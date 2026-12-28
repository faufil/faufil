import { MAX_LAYER_IMAGE_BYTES } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import { isAcceptedLayerImage } from './layer-image-api'

const file = (name: string, type: string, size = 10) =>
	new File([new Uint8Array(size)], name, { type })

describe('isAcceptedLayerImage', () => {
	it('takes a PNG or a JPG', () => {
		expect(isAcceptedLayerImage(file('plan.png', 'image/png'))).toBeNull()
		expect(isAcceptedLayerImage(file('scan.jpg', 'image/jpeg'))).toBeNull()
	})

	it('refuses another type, whatever its name says', () => {
		expect(isAcceptedLayerImage(file('plan.png', 'image/gif'))).toBe('not-an-image')
		expect(isAcceptedLayerImage(file('notes.pdf', 'application/pdf'))).toBe('not-an-image')
	})

	it('goes by the extension when the drop carries no type', () => {
		expect(isAcceptedLayerImage(file('PLAN.JPEG', ''))).toBeNull()
		expect(isAcceptedLayerImage(file('notes.txt', ''))).toBe('not-an-image')
	})

	it('refuses a file over the cap before sending it', () => {
		expect(isAcceptedLayerImage(file('big.png', 'image/png', MAX_LAYER_IMAGE_BYTES + 1))).toBe(
			'too-large',
		)
	})
})
