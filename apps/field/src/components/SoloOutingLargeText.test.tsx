import { StyleSheet } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

jest.mock('react-i18next', () => ({
	useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'fr' } }),
}))
jest.mock('../lib/notifications/reminder-health', () => ({
	checkReminderPermissions: async () => ({ notificationsDenied: false, exactAlarmMissing: false }),
	openExactAlarmSettings: async () => undefined,
}))

// Same Proxy mock as DestinationCard.test.tsx: the only way to set the system text size.
const mockUseWindowDimensions = jest.fn()
jest.mock('react-native', () => {
	const actual = jest.requireActual('react-native')
	return new Proxy(actual, {
		get(target, prop, receiver) {
			if (prop === 'useWindowDimensions') return mockUseWindowDimensions
			return Reflect.get(target, prop, receiver)
		},
	})
})

import type { SoloOutingApi } from '../hooks/soloOutingTypes'
import { quietSoloApi } from '../test-utils/solo-outing-api'
import { SoloOutingCard } from './SoloOutingCard'
import { LARGE_BANNER_FONT_CAP } from './SoloOutingCompactCard'
import { Text } from './Text'

const SCREEN = { width: 360, height: 640, scale: 2 }
const setFontScale = (fontScale: number) =>
	mockUseWindowDimensions.mockReturnValue({ ...SCREEN, fontScale })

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

beforeEach(() => setFontScale(2))

afterEach(async () => {
	await act(async () => {
		renderer?.unmount()
	})
	renderer = null
})

async function render(overrides: Partial<SoloOutingApi> = {}) {
	const solo = makeSolo(overrides)
	await act(async () => {
		renderer = TestRenderer.create(
			<SoloOutingCard solo={solo} outing={outing} onOpenOptions={() => {}} />,
		)
	})
	return solo
}

const find = (testID: string) => renderer?.root.findAllByProps({ testID }) ?? []
const shown = (testID: string) => find(testID).length > 0
// What is written on screen, not what is read out (the toggle's label says it all).
const texts = () =>
	JSON.stringify(renderer?.root.findAllByType(Text).map((node) => node.props.children) ?? [])
const toggle = () =>
	act(async () => {
		find('solo-outing-toggle')[0]?.props.onPress()
	})
const bannerMaxHeight = () => {
	const host = renderer?.root.findAll(
		(node) => node.props.testID === 'solo-outing-banner' && typeof node.type === 'string',
	)[0]
	return StyleSheet.flatten(host?.props.style)?.maxHeight
}

describe('the Sortie en solo at a large text size', () => {
	it('keeps to a quarter of the screen', async () => {
		await render()
		expect(bannerMaxHeight()).toBe(SCREEN.height / 4)
	})

	it('shows the next question and its answer, the rest behind a tap', async () => {
		const solo = await render()
		expect(texts()).toContain('field.soloOuting.nextCheckIn')
		expect(texts()).not.toContain('field.soloOuting.inMinutes')
		expect(texts()).not.toContain('field.soloOuting.bannerTitle')
		await toggle()
		expect(texts()).toContain('field.soloOuting.inMinutes')
		expect(texts()).toContain('field.soloOuting.bannerTitle')
		await toggle()
		expect(texts()).not.toContain('field.soloOuting.inMinutes')
		await act(async () => {
			find('solo-check-in')[0]?.props.onPress()
		})
		expect(solo.checkIn).toHaveBeenCalled()
	})

	it('says it is folded to a screen reader', async () => {
		await render()
		expect(find('solo-outing-toggle')[0]?.props.accessibilityState).toEqual({ expanded: false })
		await toggle()
		expect(find('solo-outing-toggle')[0]?.props.accessibilityState).toEqual({ expanded: true })
	})

	it('opens on a reminder warning, and marks it once folded by hand', async () => {
		await render({ remindersFailed: true })
		expect(shown('solo-reminders-failed')).toBe(true)
		expect(shown('solo-warning-folded')).toBe(false)
		expect(bannerMaxHeight()).toBe(SCREEN.height / 4)
		await toggle()
		expect(shown('solo-reminders-failed')).toBe(false)
		expect(shown('solo-warning-folded')).toBe(true)
	})

	it.each([
		['a Check-in', {}, ['solo-check-in', 'solo-options']],
		[
			'the end question',
			{ overdue: true, nextReminderKind: 'end' as const },
			['solo-end-now', 'solo-continue', 'solo-options'],
		],
	])('keeps the answers to %s on screen, at a capped text size', async (_, overrides, ids) => {
		await render(overrides)
		for (const id of ids) expect(shown(id)).toBe(true)
		const answers = renderer?.root
			.findAllByType(Text)
			.filter((node) => /allGood|endNow|continue/.test(String(node.props.children)))
		expect(answers?.length).toBeGreaterThan(0)
		for (const label of answers ?? []) {
			expect(label.props.maxFontSizeMultiplier).toBe(LARGE_BANNER_FONT_CAP)
		}
	})

	it('stays the regular card below the large text size', async () => {
		setFontScale(1.3)
		await render({ remindersFailed: true })
		expect(shown('solo-outing-toggle')).toBe(false)
		expect(shown('solo-reminders-failed')).toBe(true)
		expect(texts()).toContain('field.soloOuting.inMinutes')
	})
})
