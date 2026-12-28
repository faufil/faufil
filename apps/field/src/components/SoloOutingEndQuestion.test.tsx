import TestRenderer, { act } from 'react-test-renderer'

jest.mock('react-i18next', () => ({
	useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'fr' } }),
}))

import type { SoloOutingApi } from '../hooks/soloOutingTypes'
import { quietSoloApi } from '../test-utils/solo-outing-api'
import { lightOnlyColors, withScheme } from '../theme/dark-render.test-harness'
import { SoloOutingCard } from './SoloOutingCard'

const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000)

const outing = {
	id: 'outing',
	plannedEndAt: inMinutes(-1),
	checkInIntervalMinutes: 60,
	graceMinutes: 5,
	nextCheckInDueAt: inMinutes(-1),
	noNetworkUntil: null,
	lastCheckInAt: null,
}

function makeSolo(overrides: Partial<SoloOutingApi>): SoloOutingApi {
	return {
		...quietSoloApi(),
		enabled: true,
		defaults: { checkInIntervalMinutes: 60, graceMinutes: 5 },
		outing,
		nextReminderAt: inMinutes(-1),
		nextReminderKind: 'end',
		alarmAt: inMinutes(4),
		overdue: true,
		start: jest.fn(async () => true),
		checkIn: jest.fn(async () => undefined),
		announceNoNetwork: jest.fn(async () => true),
		end: jest.fn(async () => undefined),
		...overrides,
	}
}

let renderer: TestRenderer.ReactTestRenderer | null = null

afterEach(async () => {
	await act(async () => renderer?.unmount())
	renderer = null
})

async function render(overrides: Partial<SoloOutingApi> = {}, dark = false) {
	const solo = makeSolo(overrides)
	await act(async () => {
		renderer = TestRenderer.create(
			withScheme(
				dark ? 'dark' : undefined,
				<SoloOutingCard solo={solo} outing={outing} onOpenOptions={() => {}} />,
			),
		)
	})
	return solo
}

const shown = (testID: string) => (renderer?.root.findAllByProps({ testID }) ?? []).length > 0
const press = (testID: string) =>
	act(async () => {
		renderer?.root.findAllByProps({ testID })[0]?.props.onPress()
	})
const texts = () => JSON.stringify(renderer?.toJSON())

// « Tout va bien » alone kept the Sortie going: the end question offers both answers.
describe('« Sortie terminée ? » on the Sortie en solo card', () => {
	it('ends the Sortie from the question itself', async () => {
		const solo = await render()
		expect(texts()).toContain('field.soloOuting.endReminderTitle')
		expect(shown('solo-check-in')).toBe(false)
		await press('solo-end-now')
		expect(solo.end).toHaveBeenCalled()
		expect(solo.checkIn).not.toHaveBeenCalled()
	})

	it('counts « Continuer » as a Check-in', async () => {
		const solo = await render()
		expect(texts()).toContain('field.soloOuting.continue')
		await press('solo-continue')
		expect(solo.checkIn).toHaveBeenCalled()
		expect(solo.end).not.toHaveBeenCalled()
	})

	it('keeps « Tout va bien » for an ordinary Check-in', async () => {
		await render({ nextReminderKind: 'check-in' })
		expect(shown('solo-check-in')).toBe(true)
		expect(shown('solo-end-now')).toBe(false)
	})

	it('waits for the end before asking', async () => {
		await render({ overdue: false, nextReminderAt: inMinutes(20) })
		expect(shown('solo-check-in')).toBe(true)
		expect(shown('solo-end-now')).toBe(false)
	})

	it('paints both answers only in dark colors', async () => {
		await render({}, true)
		expect(renderer ? lightOnlyColors(renderer.root) : ['not rendered']).toEqual([])
	})
})
