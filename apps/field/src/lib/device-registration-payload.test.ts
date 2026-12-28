import { buildDeviceRegistrationFields } from './device-registration-payload'

const info = {
	platform: 'android' as const,
	osVersion: '14',
	deviceModel: 'Pixel 9a',
	deviceId: 'abc',
}

// Supervision terrain has to tell "we know they run Android 14" from "we have
// never been told". The whole job of this layer is to keep those two apart, because the
// client's own display helpers happily blur them.
describe('buildDeviceRegistrationFields', () => {
	it('passes real values through', () => {
		expect(buildDeviceRegistrationFields(info, '1.4.0 (28)')).toEqual({
			osVersion: '14',
			appVersion: '1.4.0 (28)',
			deviceModel: 'Pixel 9a',
		})
	})

	// getAppVersionValue() returns '—' when the native module is missing — right for the
	// Profile screen, a lie in the database. Stored, it would read as a version the
	// Supervision page cannot tell from a real one.
	it('turns the display placeholder into a real null', () => {
		expect(buildDeviceRegistrationFields(info, '—').appVersion).toBeNull()
		expect(buildDeviceRegistrationFields(info, '-').appVersion).toBeNull()
		expect(buildDeviceRegistrationFields(info, '   ').appVersion).toBeNull()
	})

	it('keeps null fields null rather than inventing a string', () => {
		expect(
			buildDeviceRegistrationFields({ ...info, osVersion: null, deviceModel: null }, null),
		).toEqual({ osVersion: null, appVersion: null, deviceModel: null })
	})

	// getDeviceInfo() never throws, but its callers still guard it with `.catch(() => null)`
	// — and a device that can say nothing about itself must still register for push.
	it('survives device info being absent entirely', () => {
		expect(buildDeviceRegistrationFields(null, '1.4.0 (28)')).toEqual({
			osVersion: null,
			appVersion: '1.4.0 (28)',
			deviceModel: null,
		})
	})

	it('trims incidental whitespace instead of storing it', () => {
		expect(buildDeviceRegistrationFields({ ...info, osVersion: ' 17.5 ' }, ' 2.0 ')).toMatchObject({
			osVersion: '17.5',
			appVersion: '2.0',
		})
	})
})
