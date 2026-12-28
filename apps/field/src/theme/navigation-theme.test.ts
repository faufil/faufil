import { navigationTheme } from './navigation-theme'
import { themeColors } from './tokens'

describe('navigationTheme', () => {
	it('takes the dark background and marks the theme dark', () => {
		const theme = navigationTheme({ scheme: 'dark', colors: themeColors.dark })
		expect(theme.dark).toBe(true)
		expect(theme.colors.background).toBe(themeColors.dark.background)
	})

	it('stays light in the light theme', () => {
		const theme = navigationTheme({ scheme: 'light', colors: themeColors.light })
		expect(theme.dark).toBe(false)
		expect(theme.colors.background).toBe(themeColors.light.background)
	})
})
