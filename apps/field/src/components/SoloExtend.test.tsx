import TestRenderer, { act } from 'react-test-renderer'

jest.mock('react-i18next', () => ({
	useTranslation: () => ({
		t: (key: string, options?: { time?: string }) =>
			options?.time ? `${key} ${options.time}` : key,
		i18n: { language: 'fr' },
	}),
}))
jest.mock('../lib/notifications/reminder-health', () => ({
	checkReminderPermissions: async () => ({ notificationsDenied: false, exactAlarmMissing: false }),
	openExactAlarmSettings: async () => undefined,
}))
const mockLiaison = { status: 'established' }
jest.mock('../hooks/useLiaison', () => ({ useLiaisonState: () => mockLiaison }))

import type { SoloOutingApi } from '../hooks/soloOutingTypes'
import { formatClockTime } from '../lib/format-clock-time'
import { quietSoloApi } from '../test-utils/solo-outing-api'
import { SoloOutingMenuSheet } from './SoloOutingMenuSheet'
import { SoloOutingSection } from './SoloOutingSection'

const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000)
const plannedEndAt = inMinutes(120)

function makeSolo(overrides: Partial<SoloOutingApi> = {}): SoloOutingApi {
	return {
		...quietSoloApi(),
		enabled: true,
		defaults: { checkInIntervalMinutes: 60, graceMinutes: 5 },
		outing: {
			id: 'outing',
			plannedEndAt,
			checkInIntervalMinutes: 60,
			graceMinutes: 5,
			nextCheckInDueAt: inMinutes(30),
			noNetworkUntil: null,
			lastCheckInAt: null,
		},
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
	mockLiaison.status = 'established'
	await act(async () => {
		renderer?.unmount()
	})
	renderer = null
})

async function render(overrides: Partial<SoloOutingApi> = {}) {
	const solo = makeSolo(overrides)
	await act(async () => {
		renderer = TestRenderer.create(
			<SoloOutingSection solo={solo} startOpen={false} onStartClose={() => {}} />,
		)
	})
	return solo
}

const find = (testID: string) => renderer?.root.findAllByProps({ testID }) ?? []
const press = (testID: string) => {
	const [target] = find(testID)
	expect(target).toBeDefined()
	return act(async () => {
		target?.props.onPress()
	})
}
// Longer than a sheet's close (180 ms, `useAnimatedSheetVisibility`), so the menu's own
// dismissal has fired and a sheet asked to close has unmounted.
const waitSheetClose = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 250)))
const lateMenuDismissal = () =>
	act(async () => {
		renderer?.root.findByType(SoloOutingMenuSheet).props.onDismissed()
	})
const texts = () => JSON.stringify(renderer?.toJSON())
const clock = (date: Date) => formatClockTime(date, 'fr')

// « Prolonger » a running Sortie.
describe('« Prolonger » on the phone', () => {
	it('opens from « ⋯ », shows the new end, and asks for the chosen duration', async () => {
		const solo = await render()
		await press('solo-options')
		await press('solo-extend')
		// The sheet opens once the menu has gone. A late second report of that dismissal
		// must leave the sheet open.
		await waitSheetClose()
		await lateMenuDismissal()
		await waitSheetClose()
		expect(texts()).toContain(
			`field.soloOuting.extendConfirm ${clock(new Date(plannedEndAt.getTime() + 60 * 60_000))}`,
		)
		await press('solo-extend-duration-120')
		await press('solo-extend-confirm')
		expect(solo.extend).toHaveBeenCalledWith(120)
	})

	it('starts a second extension from the end the waiting one gives', async () => {
		const pendingUntil = inMinutes(240)
		await render({ extensionPendingUntil: pendingUntil })
		await press('solo-options')
		await press('solo-extend')
		await waitSheetClose()
		expect(texts()).toContain(
			`field.soloOuting.extendConfirm ${clock(new Date(pendingUntil.getTime() + 60 * 60_000))}`,
		)
	})

	it('says on the card that the extension waits for the network', async () => {
		mockLiaison.status = 'lost'
		const until = inMinutes(180)
		await render({ extensionPendingUntil: until })
		expect(texts()).toContain(`field.soloOuting.extendPending ${clock(until)}`)
	})

	it('says when the server refused it', async () => {
		await render({ extensionRefused: true })
		expect(texts()).toContain('field.soloOuting.extendRefused')
	})
})
