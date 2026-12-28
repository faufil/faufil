import TestRenderer, { act } from 'react-test-renderer'

jest.mock('react-i18next', () => ({
	useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'fr' } }),
}))
jest.mock('../lib/notifications/reminder-health', () => ({
	checkReminderPermissions: async () => ({ notificationsDenied: false, exactAlarmMissing: false }),
	openExactAlarmSettings: async () => undefined,
}))
jest.mock('../hooks/useLargeText', () => ({ useLargeText: () => false }))

import type { SoloOutingApi } from '../hooks/soloOutingTypes'
import { quietSoloApi } from '../test-utils/solo-outing-api'
import { lightOnlyColors, withScheme } from '../theme/dark-render.test-harness'
import { BottomSheet } from './BottomSheet'
import { SoloEndConfirmSheet } from './SoloEndConfirmSheet'
import { SoloOutingSection } from './SoloOutingSection'

const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000)

function makeSolo(overrides: Partial<SoloOutingApi> = {}): SoloOutingApi {
	return {
		...quietSoloApi(),
		enabled: true,
		defaults: { checkInIntervalMinutes: 60, graceMinutes: 5 },
		outing: {
			id: 'outing',
			plannedEndAt: inMinutes(240),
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
	await act(async () => {
		renderer?.unmount()
	})
	renderer = null
})

const tree = (solo: SoloOutingApi, dark = false) =>
	withScheme(
		dark ? 'dark' : undefined,
		<SoloOutingSection solo={solo} startOpen={false} onStartClose={() => {}} />,
	)

async function render(solo: SoloOutingApi, dark = false) {
	await act(async () => {
		renderer = TestRenderer.create(tree(solo, dark))
	})
}
const update = (solo: SoloOutingApi) => act(async () => renderer?.update(tree(solo)))

const find = (testID: string) => renderer?.root.findAllByProps({ testID }) ?? []
const shown = (testID: string) => find(testID).length > 0
const press = (testID: string) => {
	const [target] = find(testID)
	expect(target).toBeDefined()
	return act(async () => {
		target?.props.onPress()
	})
}
// Longer than a sheet's close (180 ms, `useAnimatedSheetVisibility`): the menu has gone and the
// confirmation, opened after it, is on screen; a sheet asked to close has unmounted.
const waitSheetClose = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 250)))
const confirmSheet = () => renderer?.root.findByType(SoloEndConfirmSheet)
const confirmOpen = () => confirmSheet()?.props.visible === true

async function openConfirmation() {
	await press('solo-options')
	await press('solo-end')
	await waitSheetClose()
}

// « Terminer la sortie » asks before it stops the Check-ins.
describe('« Terminer la sortie » asks first', () => {
	it('sends nothing until « Terminer » is pressed, then ends the Sortie once', async () => {
		const solo = makeSolo()
		await render(solo)
		await openConfirmation()
		expect(confirmOpen()).toBe(true)
		expect(JSON.stringify(renderer?.toJSON())).toContain('field.soloOuting.endConfirmTitle')
		expect(solo.end).not.toHaveBeenCalled()
		await press('solo-end-confirm')
		expect(solo.end).toHaveBeenCalledTimes(1)
		expect(confirmOpen()).toBe(false)
	})

	it.each([
		['« Continuer »', () => press('solo-end-cancel')],
		// Android Back and a tap outside the sheet both reach the `BottomSheet`'s own `onClose`.
		[
			'Back or a tap outside',
			() =>
				act(async () => {
					confirmSheet()?.findByType(BottomSheet).props.onClose()
				}),
		],
	])('closes on %s and leaves the Sortie as it was', async (_, dismiss) => {
		const solo = makeSolo()
		await render(solo)
		await openConfirmation()
		await dismiss()
		await waitSheetClose()
		expect(confirmOpen()).toBe(false)
		expect(solo.end).not.toHaveBeenCalled()
		expect(solo.checkIn).not.toHaveBeenCalled()
		expect(shown('solo-check-in')).toBe(true)
	})

	it('sends a single end on a double tap', async () => {
		let finish = () => {}
		const solo = makeSolo({
			end: jest.fn(
				() =>
					new Promise<void>((resolve) => {
						finish = resolve
					}),
			),
		})
		await render(solo)
		await openConfirmation()
		const [button] = find('solo-end-confirm')
		await act(async () => {
			button?.props.onPress()
			button?.props.onPress()
		})
		await act(async () => finish())
		expect(solo.end).toHaveBeenCalledTimes(1)
	})

	it('without network, ends the same way and the card says the end is waiting', async () => {
		const solo = makeSolo()
		await render(solo)
		await openConfirmation()
		await press('solo-end-confirm')
		expect(solo.end).toHaveBeenCalledTimes(1)
		// What `useSoloOuting` reports once the end is queued in the outbox.
		await update({ ...solo, outing: null, endQueued: true })
		await waitSheetClose()
		expect(shown('solo-end-pending')).toBe(true)
		expect(confirmOpen()).toBe(false)
	})

	it.each([
		['a Check-in falls due', { overdue: true, nextReminderAt: inMinutes(-1) }],
		['the Sortie is ended elsewhere', { outing: null }],
	] as const)('closes when %s, and does not come back', async (_, change) => {
		const solo = makeSolo()
		await render(solo)
		await openConfirmation()
		await update({ ...solo, ...change })
		expect(confirmOpen()).toBe(false)
		// Back to a quiet Sortie: the closed confirmation stays closed.
		await update(solo)
		await waitSheetClose()
		expect(confirmOpen()).toBe(false)
		expect(solo.end).not.toHaveBeenCalled()
	})

	it('still ends when the Check-in was already overdue at the tap', async () => {
		const solo = makeSolo({ overdue: true, nextReminderAt: inMinutes(-1) })
		await render(solo)
		await openConfirmation()
		expect(confirmOpen()).toBe(true)
		await press('solo-end-confirm')
		expect(solo.end).toHaveBeenCalledTimes(1)
	})

	it('paints the confirmation only in dark colors', async () => {
		await render(makeSolo(), true)
		await openConfirmation()
		expect(confirmOpen()).toBe(true)
		expect(renderer ? lightOnlyColors(renderer.root) : ['not rendered']).toEqual([])
	})
})
