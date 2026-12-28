import { StyleSheet, Text, View } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { Card } from '../components/Card'
import { type ColorScheme, ThemeProvider, themeColors, themedStyles, useTheme } from './index'

function renderCard(scheme?: ColorScheme) {
	const card = (
		<Card>
			<Text>Contenu</Text>
		</Card>
	)
	let renderer!: TestRenderer.ReactTestRenderer
	act(() => {
		renderer = TestRenderer.create(
			scheme ? <ThemeProvider scheme={scheme}>{card}</ThemeProvider> : card,
		)
	})
	const view = renderer.root.findAllByType(View)[0]
	const background = StyleSheet.flatten(view.props.style).backgroundColor
	act(() => renderer.unmount())
	return background
}

describe('ThemeProvider', () => {
	it('renders a shared component with the background of each theme', () => {
		const light = renderCard('light')
		const dark = renderCard('dark')
		expect(light).toBe(themeColors.light.card)
		expect(dark).toBe(themeColors.dark.card)
		expect(dark).not.toBe(light)
	})

	it('falls back to light without a provider', () => {
		expect(renderCard()).toBe(themeColors.light.card)
	})

	it('exposes the active scheme', () => {
		let seen: ColorScheme | undefined
		function Probe() {
			seen = useTheme().scheme
			return null
		}
		act(() => {
			TestRenderer.create(
				<ThemeProvider scheme="dark">
					<Probe />
				</ThemeProvider>,
			)
		})
		expect(seen).toBe('dark')
	})

	it('builds a sheet once per scheme', () => {
		const createStyles = jest.fn((colors: typeof themeColors.light) => ({
			box: { backgroundColor: colors.card },
		}))
		const useStyles = themedStyles(createStyles)
		const seen: unknown[] = []
		function Probe() {
			seen.push(useStyles())
			return null
		}
		act(() => {
			TestRenderer.create(
				<>
					<ThemeProvider scheme="dark">
						<Probe />
						<Probe />
					</ThemeProvider>
					<ThemeProvider scheme="light">
						<Probe />
					</ThemeProvider>
				</>,
			)
		})
		expect(seen[1]).toBe(seen[0])
		expect(seen[2]).not.toBe(seen[0])
		expect(createStyles).toHaveBeenCalledTimes(2)
	})
})
