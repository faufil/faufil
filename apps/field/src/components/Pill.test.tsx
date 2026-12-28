import { StyleSheet, View } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { Pill } from './Pill'

describe('Pill', () => {
	it('never stretches to the width of a column container', async () => {
		let renderer!: TestRenderer.ReactTestRenderer
		await act(() => {
			renderer = TestRenderer.create(
				<View style={{ flexDirection: 'column' }}>
					<Pill label="Organisation" backgroundColor="#000" textColor="#fff" />
				</View>,
			)
		})

		// A column's default `alignItems: 'stretch'` only stretches a child whose
		// own cross-axis size is undetermined. Pill must therefore establish its
		// own row context internally rather than rely on `alignSelf`, which would
		// also flip its vertical position in the row-based callers (AssetRow,
		// OperationPickerScreen) that already center/end-align it correctly.
		const views = renderer.root.findAllByType(View)
		const pillWrapper = views[views.length - 1]
		expect(StyleSheet.flatten(pillWrapper.props.style).flexDirection).toBe('row')

		await act(() => {
			renderer.unmount()
		})
	})
})
