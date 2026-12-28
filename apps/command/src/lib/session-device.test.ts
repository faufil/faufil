import { createI18nInstance } from '@faufil/i18n'
import { beforeAll, describe, expect, it } from 'vitest'

import { sessionActivity, sessionDeviceName } from './session-device'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

type Translate = (key: string, options?: Record<string, unknown>) => string
const fixedT = (lng: string) => i18n.getFixedT(lng) as unknown as Translate

const CHROME_LINUX =
	'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36'
const FIREFOX_WINDOWS =
	'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0'
const SAFARI_IPHONE =
	'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'
const CHROME_ANDROID =
	'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Mobile Safari/537.36'

describe('sessionDeviceName', () => {
	it.each([
		[CHROME_LINUX, 'Chrome sur Linux'],
		[FIREFOX_WINDOWS, 'Firefox sur Windows'],
		[SAFARI_IPHONE, 'Safari sur iOS'],
		[CHROME_ANDROID, 'Chrome sur Android'],
		['okhttp/4.12.0', 'App Terrain sur Android'],
		['Faufil/42 CFNetwork/3826.500.131 Darwin/24.5.0', 'App Terrain sur iOS'],
		['node', 'Appareil inconnu'],
		[null, 'Appareil inconnu'],
	])('names %s « %s »', (userAgent, name) => {
		expect(sessionDeviceName(userAgent, fixedT('fr'))).toBe(name)
	})

	it('reads in English too', () => {
		expect(sessionDeviceName('okhttp/4.12.0', fixedT('en'))).toBe('Field app on Android')
		expect(sessionDeviceName(CHROME_LINUX, fixedT('en'))).toBe('Chrome on Linux')
	})
})

describe('sessionActivity', () => {
	const now = new Date(2026, 11, 25, 12, 0)

	it('says the device in use is active now', () => {
		const session = { createdAt: now, updatedAt: now, isCurrent: true }
		expect(sessionActivity(session, now, 'fr', fixedT('fr'))).toBe('Actif maintenant')
	})

	it('shows the last activity the server knows', () => {
		const session = {
			createdAt: new Date(2026, 11, 20, 9, 0),
			updatedAt: new Date(2026, 11, 24, 18, 4),
			isCurrent: false,
		}
		expect(sessionActivity(session, now, 'fr', fixedT('fr'))).toBe('Vu hier à 18:04')
	})

	it('falls back on the sign-in date when the session was never extended', () => {
		const signedIn = new Date(2026, 11, 21, 8, 30)
		const session = { createdAt: signedIn, updatedAt: signedIn, isCurrent: false }
		expect(sessionActivity(session, now, 'fr', fixedT('fr'))).toBe('Connecté le 21 déc.')
	})
})
