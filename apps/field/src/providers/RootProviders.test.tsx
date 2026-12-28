import { createI18nInstance } from '@faufil/i18n'
import { Text } from 'react-native'
import { KeyboardProvider } from 'react-native-keyboard-controller'
import TestRenderer, { act } from 'react-test-renderer'

import { RootProviders } from './RootProviders'

// `statusBarTranslucent`/`navigationBarTranslucent` must be
// forced `true` on the mounted `KeyboardProvider` rather than left at the
// library default. See the component's own comment: leaving them unset makes
// the composer's inset math depend on a `DeviceInfo`-constant auto-detection
// that can be snapshotted before RN's own edge-to-edge flag is set, which is
// what produced the "moves, but not enough" defect this ticket investigates.
// A plain render can't see the real inset math: this only guards that
// the prop is wired, so it can't silently regress back to the library default.
describe('RootProviders', () => {
	async function render() {
		const i18n = createI18nInstance('fr')
		let renderer!: TestRenderer.ReactTestRenderer
		await act(() => {
			renderer = TestRenderer.create(
				<RootProviders
					i18n={i18n}
					customAddress=""
					profile={{
						id: 'local',
						label: 'Local',
						apiUrl: 'http://localhost:3002',
						requestOrigin: 'http://localhost:5173',
						mapStyleUrl: 'https://example.invalid/style.json',
					}}
					offgridAddress=""
					localAddress=""
					setProfile={() => {}}
					themePreference="system"
				>
					<Text>content</Text>
				</RootProviders>,
			)
		})
		return renderer
	}

	it('forces statusBarTranslucent and navigationBarTranslucent on KeyboardProvider', async () => {
		const renderer = await render()

		const provider = renderer.root.findByType(KeyboardProvider)
		expect(provider.props.statusBarTranslucent).toBe(true)
		expect(provider.props.navigationBarTranslucent).toBe(true)

		await act(() => renderer.unmount())
	})
})
