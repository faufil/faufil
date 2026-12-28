import { formatClockTime } from './format-clock-time'

it.each([
	['fr', 9, 5, '09:05'],
	['fr', 15, 1, '15:01'],
	['en', 15, 1, '3:01 PM'],
	['en', 0, 0, '12:00 AM'],
])('formatClockTime in %s at %i:%i gives %s', (language, h, m, expected) => {
	expect(formatClockTime(new Date(2026, 0, 1, h, m), language)).toBe(expected)
})
