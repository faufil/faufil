import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

import { MAP_BOTTOM_ROW_PX, MAP_CONTROL_GAP_PX } from '../lib/map-chrome-layout'
import { themeColors } from '../theme'
import { useMapScreenStyles } from './MapScreen.styles'

let styles!: ReturnType<typeof useMapScreenStyles>
function Probe() {
	styles = useMapScreenStyles()
	return null
}
act(() => {
	TestRenderer.create(createElement(Probe))
})

describe('the map scale bar', () => {
	it('stops 8 px short of the « + » above it', () => {
		const { bottom, height } = styles.scaleBarContainer
		expect(bottom + height + MAP_CONTROL_GAP_PX).toBe(MAP_BOTTOM_ROW_PX)
		expect(styles.createPoiFab.bottom).toBe(MAP_BOTTOM_ROW_PX)
		expect(MAP_CONTROL_GAP_PX).toBe(8)
	})

	it('sits on a see-through pill of the theme, not on the bare map', () => {
		expect(styles.scaleBarContainer.backgroundColor).toBe(themeColors.light.statusBarVeil)
		expect(themeColors.dark.statusBarVeil).not.toBe(themeColors.light.statusBarVeil)
		expect(styles.scaleBarContainer.borderRadius).toBeGreaterThan(0)
	})
})
