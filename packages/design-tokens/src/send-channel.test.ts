import { describe, expect, it } from 'vitest'

import { contrastRatio } from './contrast'
import { sendChannelColors } from './send-channel'

describe('send channel colors', () => {
	it.each(Object.entries(sendChannelColors))('%s carries a white icon at 4.5:1', (_, color) => {
		expect(contrastRatio(color, '#ffffff')).toBeGreaterThanOrEqual(4.5)
	})
})
