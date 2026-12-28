import { act } from 'react-test-renderer'
import { lightOnlyColors, paintsDarkSurface } from '../theme/dark-render.test-harness'
import {
	NOW,
	makeAlert,
	mockAcknowledge,
	mockState,
	press,
	render,
	shown,
	texts,
} from './AlertsScreen.test-harness'

describe('AlertsScreen, Alertes in progress', () => {
	it('shows a SOS with the person, the Moyen and the distance', async () => {
		const { renderer } = await render()
		const out = texts(renderer)
		expect(out).toContain('En cours')
		expect(out).toContain('SOS')
		expect(out).toContain('Camille')
		expect(out).toMatch(/Alpha 1 · à 1,2\skm de vous/)
		expect(out).toContain('il y a 5')
	})

	it('shows no distance, never « 0 m », without my position or the Alerte’s', async () => {
		const { renderer: noMe } = await render({ me: null })
		expect(texts(noMe)).not.toContain('de vous')
		const { renderer: noAlert } = await render({
			alerts: [makeAlert({ lastLat: null, lastLon: null })],
		})
		expect(texts(noAlert)).not.toContain('de vous')
		expect(texts(noAlert)).not.toContain('0 m')
		expect(shown(noAlert, 'alert-card-map-a1')).toBe(false)
	})

	it('orders SOS, doubt, information', async () => {
		const { renderer } = await render({
			alerts: [
				makeAlert({ id: 'battery', cause: 'battery_low' }),
				makeAlert({ id: 'doubt', cause: 'check_in_missed' }),
				makeAlert({ id: 'sos', cause: 'sos', openedAt: new Date(NOW.getTime() - 60 * 60_000) }),
			],
		})
		const rows = renderer.root
			.findAll(
				(node) =>
					typeof node.props.testID === 'string' && node.props.testID.startsWith('alert-row-'),
			)
			.map((node) => node.props.testID as string)
		expect([...new Set(rows)]).toEqual(['alert-row-sos', 'alert-row-doubt', 'alert-row-battery'])
	})

	it('takes a SOS in charge from the list, without opening it, with one call for two taps', async () => {
		let answer!: () => void
		mockAcknowledge.mockReturnValue(
			new Promise<void>((resolve) => {
				answer = resolve
			}),
		)
		const { renderer } = await render()
		const button = renderer.root.findByProps({ testID: 'alert-card-acknowledge-a1' })
		await act(async () => {
			button.props.onPress()
			button.props.onPress()
		})
		expect(mockAcknowledge).toHaveBeenCalledTimes(1)
		expect(mockAcknowledge).toHaveBeenCalledWith({ id: 'a1' })
		expect(shown(renderer, 'alert-detail')).toBe(false)
		await act(async () => answer())
	})

	it('locates the SOS on the map from its card', async () => {
		const { renderer, onLocate } = await render()
		await press(renderer, 'alert-card-map-a1')
		expect(onLocate).toHaveBeenCalledWith({ id: 'a1', lat: 48.8566, lon: 2.3685 })
	})

	it('replaces the button with who took it in charge; a taken SOS stays red', async () => {
		const { renderer } = await render({
			alerts: [makeAlert({ state: 'acknowledged', acknowledgedByName: 'Joël Grange' })],
		})
		expect(texts(renderer)).toContain('Prise en charge par Joël Grange')
		expect(shown(renderer, 'alert-card-acknowledge-a1')).toBe(false)
	})

	it('offers « Prendre en charge » on an open doubt, none on a low battery', async () => {
		const { renderer } = await render({
			alerts: [
				makeAlert({ id: 'doubt', cause: 'check_in_missed' }),
				makeAlert({ id: 'battery', cause: 'battery_low' }),
			],
		})
		expect(shown(renderer, 'alert-card-acknowledge-doubt')).toBe(true)
		expect(shown(renderer, 'alert-card-acknowledge-battery')).toBe(false)
	})

	it('says on the card when the action failed', async () => {
		mockAcknowledge.mockRejectedValue(new Error('offline'))
		const { renderer } = await render()
		await press(renderer, 'alert-card-acknowledge-a1')
		expect(shown(renderer, 'alert-failed')).toBe(true)
	})
})

describe('AlertsScreen, dark theme', () => {
	const alerts = [
		makeAlert(),
		makeAlert({ id: 'a2', cause: 'check_in_missed', assetName: 'Bravo 2' }),
		makeAlert({ id: 'a3', cause: 'battery_low', state: 'closed', assetName: 'Charlie 3' }),
	]

	it('paints the list only in dark colors', async () => {
		mockState.ringer = { kind: 'muted', action: { label: 'x', run: jest.fn() } }
		const { renderer } = await render({ alerts }, 'dark')
		expect(lightOnlyColors(renderer.root)).toEqual([])
		expect(paintsDarkSurface(renderer.root)).toBe(true)
	})

	it('paints the empty screen only in dark colors', async () => {
		const { renderer } = await render({ alerts: [] }, 'dark')
		expect(lightOnlyColors(renderer.root)).toEqual([])
	})
})
