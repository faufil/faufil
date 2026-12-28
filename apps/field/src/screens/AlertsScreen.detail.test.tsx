import { act } from 'react-test-renderer'
import { lightOnlyColors } from '../theme/dark-render.test-harness'
import {
	NOW,
	makeAlert,
	mockAcknowledge,
	mockLift,
	mockState,
	press,
	render,
	shown,
	texts,
} from './AlertsScreen.test-harness'

describe('AlertsScreen, detail', () => {
	it('shows the state, the distance, the capture time, the position and the battery', async () => {
		const { renderer, onLocate } = await render()
		await press(renderer, 'alert-row-a1')
		const out = texts(renderer)
		expect(out).toContain('Pas encore prise en charge')
		expect(out).toContain('Déclenchée à')
		expect(out).toMatch(/À 1,2\skm de vous/)
		expect(out).toContain('Relevée à')
		expect(out).toContain('48.85660, 2.36850')
		expect(out).toContain('Batterie 41 %')
		await press(renderer, 'alert-locate')
		expect(onLocate).toHaveBeenCalledWith({ id: 'a1', lat: 48.8566, lon: 2.3685 })
	})

	it('puts the back arrow in the header', async () => {
		const { renderer } = await render()
		await press(renderer, 'alert-row-a1')
		expect(texts(renderer)).not.toContain('Veille du massif')
		await press(renderer, 'operation-header-back')
		expect(shown(renderer, 'alert-detail')).toBe(false)
	})

	it('says when nothing is known of the position, and has no battery line without one', async () => {
		const { renderer } = await render({
			alerts: [
				makeAlert({ lastLat: null, lastLon: null, lastCapturedAt: null, lastBatteryLevel: null }),
			],
		})
		await press(renderer, 'alert-row-a1')
		expect(texts(renderer)).toContain('Aucune position connue')
		expect(texts(renderer)).not.toContain('Batterie')
		expect(shown(renderer, 'alert-locate')).toBe(false)
	})

	it('keeps the detail open when the position arrives after the Alerte', async () => {
		const { renderer, rerender } = await render({
			alerts: [makeAlert({ lastLat: null, lastLon: null, lastCapturedAt: null })],
		})
		await press(renderer, 'alert-row-a1')
		expect(texts(renderer)).toContain('Aucune position connue')
		await rerender([makeAlert()])
		expect(texts(renderer)).toMatch(/À 1,2\skm de vous/)
		expect(texts(renderer)).toContain('48.85660, 2.36850')
	})

	it('takes it in charge from the footer, then offers only « Lever l’alerte »', async () => {
		mockAcknowledge.mockResolvedValue({})
		const { renderer } = await render()
		await press(renderer, 'alert-row-a1')
		await press(renderer, 'alert-acknowledge')
		expect(mockAcknowledge).toHaveBeenCalledWith({ id: 'a1' })

		const { renderer: taken } = await render({
			alerts: [
				makeAlert({ state: 'acknowledged', acknowledgedBy: 'me', acknowledgedByName: 'Moi' }),
			],
		})
		await press(taken, 'alert-row-a1')
		expect(texts(taken)).toContain('Vous vous en occupez')
		expect(texts(taken)).toContain('Lever l’alerte')
		expect(shown(taken, 'alert-acknowledge')).toBe(false)
	})

	it('names who took it in charge when it is someone else', async () => {
		const { renderer } = await render({
			alerts: [
				makeAlert({ state: 'acknowledged', acknowledgedBy: 'u9', acknowledgedByName: 'Robin' }),
			],
		})
		await press(renderer, 'alert-row-a1')
		expect(texts(renderer)).toContain('Prise en charge par Robin')
	})

	it('lifts only after a confirmation', async () => {
		mockLift.mockResolvedValue({})
		const { renderer } = await render()
		await press(renderer, 'alert-row-a1')
		await press(renderer, 'alert-lift')
		expect(mockLift).not.toHaveBeenCalled()
		await press(renderer, 'alert-lift-confirm')
		expect(mockLift).toHaveBeenCalledWith({ id: 'a1' })
	})

	it('has no action on a closed Alerte, and says why it closed', async () => {
		const { renderer } = await render({
			alerts: [makeAlert({ state: 'closed', closeReason: 'lifted', closedAt: NOW })],
		})
		await press(renderer, 'alert-row-a1')
		expect(texts(renderer)).toContain('Levée à la main')
		expect(shown(renderer, 'alert-lift')).toBe(false)
		expect(shown(renderer, 'alert-acknowledge')).toBe(false)
	})

	it('tells the Responsable when the action failed', async () => {
		mockAcknowledge.mockRejectedValue(new Error('offline'))
		const { renderer } = await render()
		await press(renderer, 'alert-row-a1')
		await press(renderer, 'alert-acknowledge')
		expect(shown(renderer, 'alert-failed')).toBe(true)
	})

	it('opens the Alerte a tapped push names', async () => {
		mockState.fromPush = makeAlert({ id: 'a1' })
		const { renderer, onLogEntryOpened } = await render({
			openLogEntryId: '22222222-2222-4222-8222-222222222222',
		})
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 20))
		})
		expect(shown(renderer, 'alert-detail')).toBe(true)
		expect(onLogEntryOpened).toHaveBeenCalled()
	})

	it('opens a pushed Alerte that is not in the list', async () => {
		mockState.fromPush = makeAlert({ id: 'elsewhere' })
		const { renderer } = await render({
			alerts: [],
			openLogEntryId: '22222222-2222-4222-8222-222222222222',
		})
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 20))
		})
		expect(shown(renderer, 'alert-detail')).toBe(true)
	})
})

describe('AlertsScreen, detail in the dark theme', () => {
	const alerts = [
		makeAlert(),
		makeAlert({ id: 'a2', cause: 'check_in_missed', assetName: 'Bravo 2' }),
		makeAlert({ id: 'a3', cause: 'battery_low', state: 'closed', assetName: 'Charlie 3' }),
	]

	it('paints the detail of an Alerte only in dark colors', async () => {
		const { renderer } = await render({ alerts }, 'dark')
		await press(renderer, 'alert-row-a2')
		expect(lightOnlyColors(renderer.root)).toEqual([])
	})
})
