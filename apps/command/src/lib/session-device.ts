import { parseBrowserName } from './parse-browser-name'

// A session's device, read from the `user-agent` Better Auth stored at sign-in, with no
// parsing library. The App Terrain sends React Native's own agent: OkHttp on Android, CFNetwork
// on iOS. Order matters, as in `parseBrowserName`: Android carries « Linux » and iOS carries
// « Mac OS X ».
export type DeviceOs = 'android' | 'ios' | 'windows' | 'macos' | 'chromeos' | 'linux'

export type SessionDevice =
	| { kind: 'field'; os: 'android' | 'ios' }
	| { kind: 'browser'; browser: string | null; os: DeviceOs | null }
	| { kind: 'unknown' }

function parseOs(userAgent: string): DeviceOs | null {
	if (/Android/.test(userAgent)) return 'android'
	if (/iPhone|iPad|iPod/.test(userAgent)) return 'ios'
	if (/Windows NT/.test(userAgent)) return 'windows'
	if (/CrOS/.test(userAgent)) return 'chromeos'
	if (/Macintosh|Mac OS X/.test(userAgent)) return 'macos'
	if (/Linux/.test(userAgent)) return 'linux'
	return null
}

export function parseSessionDevice(userAgent: string | null): SessionDevice {
	if (!userAgent) return { kind: 'unknown' }
	if (/^okhttp\//i.test(userAgent)) return { kind: 'field', os: 'android' }
	if (/CFNetwork\/.*Darwin\//.test(userAgent)) return { kind: 'field', os: 'ios' }
	const browser = parseBrowserName(userAgent)
	const os = parseOs(userAgent)
	if (!browser && !os) return { kind: 'unknown' }
	return { kind: 'browser', browser, os }
}

type Translate = (key: string, options?: Record<string, unknown>) => string

export function sessionDeviceName(userAgent: string | null, t: Translate): string {
	const device = parseSessionDevice(userAgent)
	if (device.kind === 'unknown') return t('sessions.unknownDevice')
	const os = device.os ? t(`sessions.os.${device.os}`) : null
	if (device.kind === 'field') return t('sessions.fieldOn', { os })
	const browser = device.browser ?? t('sessions.browser')
	return os ? t('sessions.browserOn', { browser, os }) : browser
}

// Better Auth moves `updatedAt` when it extends a session in use, at most once a day. A session
// never extended only tells when it signed in.
const EXTENDED_AFTER_MS = 60_000

function sameDay(a: Date, b: Date): boolean {
	return (
		a.getFullYear() === b.getFullYear() &&
		a.getMonth() === b.getMonth() &&
		a.getDate() === b.getDate()
	)
}

function formatWhen(date: Date, now: Date, language: string, t: Translate): string {
	const time = date.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' })
	if (sameDay(date, now)) return t('sessions.when.today', { time })
	const yesterday = new Date(now)
	yesterday.setDate(now.getDate() - 1)
	if (sameDay(date, yesterday)) return t('sessions.when.yesterday', { time })
	const day = date.toLocaleDateString(language, {
		day: 'numeric',
		month: 'short',
		year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
	})
	return t('sessions.when.date', { date: day })
}

export function sessionActivity(
	session: { createdAt: Date | string; updatedAt: Date | string; isCurrent: boolean },
	now: Date,
	language: string,
	t: Translate,
): string {
	if (session.isCurrent) return t('sessions.activeNow')
	const createdAt = new Date(session.createdAt)
	const updatedAt = new Date(session.updatedAt)
	if (updatedAt.getTime() - createdAt.getTime() > EXTENDED_AFTER_MS) {
		return t('sessions.seen', { when: formatWhen(updatedAt, now, language, t) })
	}
	return t('sessions.signedIn', { when: formatWhen(createdAt, now, language, t) })
}
