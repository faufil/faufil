import { themeColors } from '../theme'
import { statusSurfaceColor } from './status-surface-color'

describe('statusSurfaceColor', () => {
	it('tints the status color, fainter in light than in dark', () => {
		expect(statusSurfaceColor('#1d4ed8', 'light', themeColors.light)).toBe('rgba(29, 78, 216, 0.1)')
		expect(statusSurfaceColor('#1d4ed8', 'dark', themeColors.dark)).toBe('rgba(29, 78, 216, 0.24)')
	})

	it('falls back to muted for a color it cannot read', () => {
		expect(statusSurfaceColor('red', 'light', themeColors.light)).toBe(themeColors.light.muted)
	})
})
