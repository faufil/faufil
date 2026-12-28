import { themeColors } from '../theme'
import { statusTextColor } from './status-text-color'

describe('statusTextColor', () => {
	it('keeps the status color in light, even a pale one', () => {
		expect(statusTextColor('#fde047', 'light', themeColors.light)).toBe('#fde047')
	})

	it('keeps a status color readable on the dark card', () => {
		expect(statusTextColor('#4ade80', 'dark', themeColors.dark)).toBe('#4ade80')
	})

	it('writes a dark status color in foreground on the dark card', () => {
		expect(statusTextColor('#1e3a8a', 'dark', themeColors.dark)).toBe(themeColors.dark.foreground)
	})

	it('falls back to foreground for a color it cannot read', () => {
		expect(statusTextColor('navy', 'dark', themeColors.dark)).toBe(themeColors.dark.foreground)
	})
})
