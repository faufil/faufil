import TestRenderer, { act } from 'react-test-renderer'

jest.mock('react-i18next', () => ({
	useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'fr' } }),
}))
jest.mock('../lib/notifications/reminder-health', () => ({
	checkReminderPermissions: async () => ({ notificationsDenied: false, exactAlarmMissing: false }),
	openExactAlarmSettings: async () => undefined,
}))
// The regular card: at a large text size the compact one takes over (SoloOutingLargeText.test).
jest.mock('../hooks/useLargeText', () => ({ useLargeText: () => false }))

import type { SoloOutingApi } from '../hooks/soloOutingTypes'
import { quietSoloApi } from '../test-utils/solo-outing-api'
import type { ColorScheme } from '../theme'
import { lightOnlyColors, withScheme } from '../theme/dark-render.test-harness'
import { SoloOutingSection } from './SoloOutingSection'
import { SoloStartFab } from './SoloStartFab'

const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000)

const outing = {
	id: 'outing',
	plannedEndAt: inMinutes(240),
	checkInIntervalMinutes: 60,
	graceMinutes: 5,
	nextCheckInDueAt: inMinutes(30),
	noNetworkUntil: null,
	lastCheckInAt: null,
}

function makeSolo(overrides: Partial<SoloOutingApi> = {}): SoloOutingApi {
	return {
		...quietSoloApi(),
		enabled: true,
		defaults: { checkInIntervalMinutes: 60, graceMinutes: 5 },
		outing,
		nextReminderAt: inMinutes(30),
		nextReminderKind: 'check-in',
		alarmAt: inMinutes(35),
		overdue: false,
		start: jest.fn(async () => true),
		checkIn: jest.fn(async () => undefined),
		announceNoNetwork: jest.fn(async () => true),
		end: jest.fn(async () => undefined),
		...overrides,
	}
}

let renderer: TestRenderer.ReactTestRenderer | null = null

afterEach(async () => {
	await act(async () => {
		renderer?.unmount()
	})
	renderer = null
})

async function render(
	overrides: Partial<SoloOutingApi> = {},
	view: { scheme?: ColorScheme; startOpen?: boolean } = {},
) {
	const solo = makeSolo(overrides)
	await act(async () => {
		renderer = TestRenderer.create(
			withScheme(
				view.scheme,
				<>
					<SoloStartFab solo={solo} onPress={() => {}} />
					<SoloOutingSection
						solo={solo}
						startOpen={view.startOpen ?? false}
						onStartClose={() => {}}
					/>
				</>,
			),
		)
	})
	return solo
}

const find = (testID: string) => renderer?.root.findAllByProps({ testID }) ?? []
const shown = (testID: string) => find(testID).length > 0
const press = (testID: string) => act(async () => void find(testID)[0]?.props.onPress())
const texts = () => JSON.stringify(renderer?.toJSON())

describe('the Sortie en solo on screen', () => {
	it.each([true, false])('offers to leave solo only if the Operation allows it: %s', async (on) => {
		await render({ outing: null, enabled: on })
		expect(shown('solo-start')).toBe(on)
	})

	it('counts down to the next Check-in while on time, with the answer one tap away', async () => {
		const solo = await render()
		expect(texts()).toContain('field.soloOuting.nextCheckIn')
		expect(texts()).toContain('field.soloOuting.inMinutes')
		expect(shown('solo-start')).toBe(false)
		await press('solo-check-in')
		expect(solo.checkIn).toHaveBeenCalled()
	})

	it('asks for the Check-in once the time has come', async () => {
		await render({ overdue: true, nextReminderAt: inMinutes(-1), alarmAt: inMinutes(4) })
		expect(texts()).toContain('field.soloOuting.checkInDue')
		expect(texts()).toContain('field.soloOuting.answerBefore')
	})

	it('stops promising a « before » once the grace delay is over', async () => {
		await render({ overdue: true, nextReminderAt: inMinutes(-10), alarmAt: inMinutes(-5) })
		expect(texts()).not.toContain('field.soloOuting.answerBefore')
		expect(texts()).toContain('field.soloOuting.lateCheckIn')
	})

	it('says until when the announced absence of network runs', async () => {
		await render({ noNetworkUntil: inMinutes(90) })
		expect(texts()).toContain('field.soloOuting.noNetworkAnnounced')
		expect(texts()).not.toContain('field.soloOuting.inMinutes')
	})

	it('keeps the two other gestures behind « ⋯ »', async () => {
		const solo = await render()
		expect(shown('solo-end')).toBe(false)
		expect(shown('solo-no-network')).toBe(false)
		await press('solo-options')
		expect(shown('solo-no-network')).toBe(true)
		await press('solo-end')
		expect(solo.end).not.toHaveBeenCalled()
	})

	it('warns when the phone may not ring', async () => {
		await render({ exactAlarmMissing: true })
		expect(shown('solo-exact-alarm')).toBe(true)
	})

	it('says the end is waiting, with no gesture left', async () => {
		await render({ outing: null, endQueued: true })
		expect(shown('solo-end-pending')).toBe(true)
		expect(shown('solo-check-in')).toBe(false)
		expect(shown('solo-start')).toBe(false)
	})
})

describe('the Sortie en solo in the dark theme', () => {
	const dark = () => (renderer ? lightOnlyColors(renderer.root) : ['not rendered'])

	it('paints the start button and the start sheet only in dark colors', async () => {
		await render({ outing: null, exactAlarmMissing: true }, { scheme: 'dark', startOpen: true })
		expect(shown('solo-start')).toBe(true)
		expect(dark()).toEqual([])
	})

	it('paints the running card only in dark colors', async () => {
		await render({}, { scheme: 'dark' })
		expect(dark()).toEqual([])
	})

	it('paints a due Check-in and its warnings only in dark colors', async () => {
		await render(
			{ overdue: true, notificationsDenied: true, exactAlarmMissing: true, remindersFailed: true },
			{ scheme: 'dark' },
		)
		expect(dark()).toEqual([])
	})

	it('paints the options and the no-network sheet only in dark colors', async () => {
		await render({}, { scheme: 'dark' })
		await press('solo-options')
		expect(dark()).toEqual([])
		await press('solo-no-network')
		expect(dark()).toEqual([])
	})
})
