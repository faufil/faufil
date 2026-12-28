jest.mock('react-native-background-geolocation', () => ({
	__esModule: true,
	default: {
		LogLevel: { Verbose: 5, Off: 0 },
		DesiredAccuracy: { High: -1 },
		LocationFilterPolicy: { Conservative: 2 },
		logger: { ORDER_DESC: -1 },
	},
}))

import { buildSdkConfig } from './sdk-config'

// The SDK's Android texts follow the app's typography (no em dash, curly apostrophes).
describe('location SDK texts', () => {
	const config = buildSdkConfig({
		url: null,
		token: null,
		operationId: null,
		paused: false,
		soloAwake: false,
		trialIndicator: false,
	})
	const notification = config.app?.notification ?? {}
	const rationale = config.app?.backgroundPermissionRationale ?? {}
	const texts = [...Object.values(notification), ...Object.values(rationale)].filter(
		(value): value is string => typeof value === 'string',
	)

	it('posts on our silent mission channel, not one of its own', () => {
		expect([notification.channelId, notification.channelName]).toEqual(['mission', undefined])
	})

	it.each(texts)('« %s » has no em dash and no straight apostrophe', (text) => {
		expect(text).not.toMatch(/[—']/)
	})
})
