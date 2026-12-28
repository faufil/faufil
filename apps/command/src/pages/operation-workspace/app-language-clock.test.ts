import type { TFunction } from 'i18next'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { SoloOutingRow } from './alert-presentation'
import { formatJournalTime } from './journal-entry-row'
import { formatMapBubbleSuffix } from './message-meta'
import { formatMessageTime } from './messages-panel-helpers'
import { clock, soloOutingTitle } from './solo-outing-tip'

// Every clock of the App Coordination follows the app's language, whatever the
// browser's. The browser's locale is what `Intl` and `Date#toLocale…` fall back to when
// given none: stand in for it by filling that missing argument.
function simulateBrowserLocale(browser: string) {
	class FakeDateTimeFormat extends Intl.DateTimeFormat {
		constructor(locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) {
			super(locales ?? browser, options)
		}
	}
	vi.stubGlobal('Intl', Object.assign(Object.create(Intl), { DateTimeFormat: FakeDateTimeFormat }))
	for (const method of ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString'] as const) {
		const real = Date.prototype[method]
		vi.spyOn(Date.prototype, method).mockImplementation(function (
			this: Date,
			locales?: Intl.LocalesArgument,
			options?: Intl.DateTimeFormatOptions,
		) {
			return real.call(this, locales ?? browser, options)
		})
	}
}

afterEach(() => {
	vi.unstubAllGlobals()
	vi.restoreAllMocks()
})

// 00:58 local time: « 12:58 AM » in English, « 00:58 » in French.
const AT = new Date(2026, 11, 23, 0, 58, 0)
const LATER = new Date(AT.getTime() + 60 * 60_000)

// `t` echoes the time it was given, so the assertions see the formatted clock.
const t = ((_key: string, options?: Record<string, unknown>) =>
	String(options?.time ?? '')) as unknown as TFunction

function clocks(language: string) {
	const outing = {
		nextCheckInDueAt: AT.toISOString(),
		plannedEndAt: LATER.toISOString(),
		checkInIntervalMinutes: 30,
		graceMinutes: 10,
		noNetworkUntil: null,
	} as unknown as SoloOutingRow
	return {
		messages: formatMessageTime(AT, language),
		mapBubble: formatMapBubbleSuffix(
			// Position read five minutes after the message was written: the bubble says when.
			{ createdAt: AT, capturedAt: new Date(AT.getTime() + 6 * 60_000) },
			'anchored',
			t,
			language,
		),
		soloOutingChip: clock(AT, language),
		soloOutingTip: soloOutingTitle(
			t,
			outing,
			{ state: 'grace', tone: 'warning', overdueMs: 0 },
			language,
		),
		journal: formatJournalTime(AT, language),
	}
}

describe('the app language sets every clock', () => {
	it('writes 12-hour English times everywhere in a French browser', () => {
		simulateBrowserLocale('fr-FR')
		for (const [surface, text] of Object.entries(clocks('en'))) {
			expect(text, surface).toMatch(/\d{1,2}:\d{2}(:\d{2})?\s?[AP]M/)
		}
	})

	it('writes 24-hour times everywhere when the app is in French, in an English browser', () => {
		simulateBrowserLocale('en-US')
		for (const [surface, text] of Object.entries(clocks('fr'))) {
			expect(text, surface).toMatch(/\b[0-2]\d:\d{2}/)
			expect(text, surface).not.toMatch(/[AP]M/)
		}
	})
})
