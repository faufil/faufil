import TestRenderer, { act } from 'react-test-renderer'

import { useMapNavigationTargets } from './useMapNavigationTargets'

let hookResult: ReturnType<typeof useMapNavigationTargets>

function Probe() {
	hookResult = useMapNavigationTargets()
	return null
}

async function renderProbe() {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(<Probe />)
	})
	return renderer
}

describe('useMapNavigationTargets (extracted from MainTabs.tsx)', () => {
	it('starts on the Map tab with nothing located', async () => {
		await renderProbe()
		expect(hookResult.activeTab).toBe('Map')
		expect(hookResult.reportedRoute).toBe('Map')
		expect(hookResult.locatedAsset).toBeNull()
		expect(hookResult.locatedPoi).toBeNull()
	})

	it('onTabFocus updates both activeTab and reportedRoute for an ordinary tab', async () => {
		await renderProbe()
		act(() => {
			hookResult.onTabFocus('Messages')
		})
		expect(hookResult.activeTab).toBe('Messages')
		expect(hookResult.reportedRoute).toBe('Messages')
	})

	// A feedback submitted from "Plus" must still report the screen the
	// tester actually came from, so focusing "More" moves activeTab but leaves
	// reportedRoute at whatever it last was.
	it('onTabFocus("More") updates activeTab but leaves reportedRoute at the last non-Profile tab', async () => {
		await renderProbe()
		act(() => {
			hookResult.onTabFocus('Messages')
		})
		act(() => {
			hookResult.onTabFocus('More')
		})
		expect(hookResult.activeTab).toBe('More')
		expect(hookResult.reportedRoute).toBe('Messages')
	})

	it('locateAsset/locatePoi record the located target', async () => {
		await renderProbe()
		const asset = { id: 'asset-1', name: 'Alpha 2', crewUserIds: ['user-1'] }
		act(() => {
			hookResult.locateAsset(asset)
		})
		expect(hookResult.locatedAsset).toEqual(asset)

		const poi = { id: 'poi-1', lat: 45.75, lon: 4.85 }
		act(() => {
			hookResult.locatePoi(poi)
		})
		expect(hookResult.locatedPoi).toEqual(poi)
	})

	it('clearLocatedTargets clears both located targets', async () => {
		await renderProbe()
		act(() => {
			hookResult.locateAsset({ id: 'asset-1', name: 'Alpha 2', crewUserIds: [] })
			hookResult.locatePoi({ id: 'poi-1', lat: 45.75, lon: 4.85 })
		})
		act(() => {
			hookResult.clearLocatedTargets()
		})
		expect(hookResult.locatedAsset).toBeNull()
		expect(hookResult.locatedPoi).toBeNull()
	})
})
