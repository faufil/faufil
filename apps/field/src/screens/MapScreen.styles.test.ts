import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'
import { MAP_BOTTOM_ROW_PX, MAP_MESSAGES_BOTTOM_PX } from '../lib/map-chrome-layout'
import { MAP_CONTROL_SIZE_PX } from '../lib/map-layout'
import { useMapScreenStyles } from './MapScreen.styles'

let styles!: ReturnType<typeof useMapScreenStyles>
function Probe() {
	styles = useMapScreenStyles()
	return null
}
act(() => {
	TestRenderer.create(createElement(Probe))
})
// The round map controls all derive from MAP_CONTROL_SIZE_PX: these tests guard that
// single source rather than the exact pixel value, so no consumer drifts from the rest.
describe('MapScreen round map controls', () => {
	it('sizes centerOnMeFab and mapSettingsButton off the shared constant (48px)', () => {
		expect(MAP_CONTROL_SIZE_PX).toBe(48)
		const size = { width: MAP_CONTROL_SIZE_PX, height: MAP_CONTROL_SIZE_PX }
		expect(styles.centerOnMeFab).toMatchObject(size)
		expect(styles.mapSettingsButton).toMatchObject(size)
		expect(styles.mapSettingsButton.borderRadius).toBe(MAP_CONTROL_SIZE_PX / 2)
	})
	// The route notice is a passing message now: in the column above the bottom row.
	it('stacks the passing messages above the bottom row of buttons', () => {
		expect(styles.messages.bottom).toBe(MAP_MESSAGES_BOTTOM_PX)
		expect(MAP_MESSAGES_BOTTOM_PX).toBeGreaterThan(MAP_BOTTOM_ROW_PX + MAP_CONTROL_SIZE_PX)
		expect(styles.centerOnMeFab.bottom).toBe(MAP_BOTTOM_ROW_PX)
		expect(styles.createPoiFab).toMatchObject({ bottom: MAP_BOTTOM_ROW_PX, width: 48 })
	})
})
