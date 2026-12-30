import { describe, expect, it } from 'vitest'

import {
	SERVER_VARS,
	ServerConfigError,
	renderEnvExample,
	serverConfig,
	validateServerConfig,
} from './server-config'

describe('serverConfig', () => {
	it('applies the documented defaults on an empty environment', () => {
		const c = serverConfig({})
		expect(c.port).toBe(3002)
		expect(c.databaseUrl).toBe('postgres://navis:navis@localhost:5432/navis')
		expect(c.mqttUrl).toBe('mqtt://localhost:1883')
		expect(c.apiBaseUrl).toBe('http://localhost:3002')
		expect(c.webOrigins).toEqual(['http://localhost:5173'])
		expect(c.deploymentMode).toBe('self-hosted')
		expect(c.smtp).toEqual({
			host: 'localhost',
			port: 1025,
			from: 'Faufil <no-reply@faufil.local>',
			secure: false,
			auth: undefined,
		})
		expect(c.authRateLimit).toEqual({ enabled: undefined, windowSeconds: 60, maxRequests: 5 })
		expect(c.tracker).toEqual({
			warningSeconds: 60,
			silentSeconds: 300,
			lowBatteryPercent: 20,
			lookbackSeconds: 86400,
		})
		expect(c.uploadsDir).toBe('./data/uploads')
		expect(c.apns).toBeUndefined()
	})

	it('treats empty strings as unset', () => {
		const c = serverConfig({ SMTP_USER: '', SENTRY_DSN: '  ', PORT: '' })
		expect(c.smtp.auth).toBeUndefined()
		expect(c.sentryDsn).toBeUndefined()
		expect(c.port).toBe(3002)
	})

	it('splits the web origin allow-list, first entry first', () => {
		const c = serverConfig({ FAUFIL_WEB_ORIGIN: 'https://app.example.org, https://example.org' })
		expect(c.webOrigins).toEqual(['https://app.example.org', 'https://example.org'])
	})

	it('falls back to the default for a malformed value instead of throwing', () => {
		expect(serverConfig({ PORT: 'abc' }).port).toBe(3002)
		expect(serverConfig({ FAUFIL_TRACKER_STALE_WARNING_SECONDS: '-4' }).tracker.warningSeconds).toBe(
			60,
		)
	})

	it('assembles APNs only when all four values are present', () => {
		const full = {
			APNS_KEY_P8: 'pem',
			APNS_KEY_ID: 'k',
			APNS_TEAM_ID: 't',
			APNS_BUNDLE_ID: 'b',
			APNS_PRODUCTION: 'true',
		}
		expect(serverConfig(full).apns).toEqual({
			keyP8: 'pem',
			keyId: 'k',
			teamId: 't',
			bundleId: 'b',
			production: true,
		})
		expect(serverConfig({ ...full, APNS_TEAM_ID: '' }).apns).toBeUndefined()
	})
})

describe('validateServerConfig', () => {
	it('accepts an empty non-production environment', () => {
		expect(() => validateServerConfig({})).not.toThrow()
	})

	it('lists every problem at once, naming the variables', () => {
		try {
			validateServerConfig({
				PORT: 'abc',
				SMTP_PORT: '99999',
				FAUFIL_DEPLOYMENT_MODE: 'cloudd',
				ORS_COVERAGE_EXTENT: '1,2',
			})
			expect.unreachable()
		} catch (error) {
			expect(error).toBeInstanceOf(ServerConfigError)
			const names = (error as ServerConfigError).issues.map((i) => i.name)
			expect(names).toEqual(
				expect.arrayContaining([
					'PORT',
					'SMTP_PORT',
					'FAUFIL_DEPLOYMENT_MODE',
					'ORS_COVERAGE_EXTENT',
				]),
			)
			expect((error as Error).message).toContain('PORT')
		}
	})

	it('requires the auth secret in production only', () => {
		expect(() => validateServerConfig({ NODE_ENV: 'production' })).toThrow(/BETTER_AUTH_SECRET/)
		expect(() =>
			validateServerConfig({ NODE_ENV: 'production', BETTER_AUTH_SECRET: 'x' }),
		).not.toThrow()
	})

	it('never echoes a secret value back', () => {
		try {
			validateServerConfig({ FEEDBACK_WEBHOOK_URL: 'not-a-url-supersecret' })
			expect.unreachable()
		} catch (error) {
			expect((error as Error).message).toContain('FEEDBACK_WEBHOOK_URL')
			expect((error as Error).message).not.toContain('supersecret')
		}
	})

	it('rejects half-configured TLS, APNs, and inverted tracker thresholds', () => {
		expect(() => validateServerConfig({ API_TLS_KEY_PATH: '/k' })).toThrow(/API_TLS_CERT_PATH/)
		expect(() => validateServerConfig({ APNS_KEY_ID: 'k' })).toThrow(/APNS_KEY_P8/)
		expect(() =>
			validateServerConfig({
				FAUFIL_TRACKER_STALE_WARNING_SECONDS: '400',
				FAUFIL_TRACKER_STALE_SILENT_SECONDS: '300',
			}),
		).toThrow(/FAUFIL_TRACKER_STALE_WARNING_SECONDS/)
	})
})

describe('declarations', () => {
	it('declare each variable once', () => {
		const names = SERVER_VARS.map((v) => v.name)
		expect(new Set(names).size).toBe(names.length)
	})

	it('render one line per variable in the generated .env.example', () => {
		const out = renderEnvExample()
		for (const { name } of SERVER_VARS) expect(out).toMatch(new RegExp(`^(# )?${name}=`, 'm'))
	})
})
