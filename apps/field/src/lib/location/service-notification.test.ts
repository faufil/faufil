const mockSetConfig = jest.fn(async (..._args: unknown[]) => ({}))
jest.mock('react-native-background-geolocation', () => ({
	__esModule: true,
	default: { setConfig: (...args: unknown[]) => mockSetConfig(...args) },
}))
jest.mock('../notifications', () => ({ MISSION_NOTIFICATION_CHANNEL_ID: 'mission' }))
jest.mock('../notifications/unused-channels', () => ({ deleteUnusedChannels: async () => {} }))
jest.mock('../language', () => ({ loadStoredLanguage: async () => 'fr' }))

import { applyServiceNotification, serviceNotificationConfig } from './service-notification'

describe('the SDK notification', () => {
	it('sits on our silent channel and stays while positions are acquired, still or moving', () => {
		expect(serviceNotificationConfig()).toMatchObject({
			channelId: 'mission',
			sticky: true,
			title: 'Faufil',
			text: 'Suivi actif',
		})
	})

	it('keeps the last text for the next ready() or reset(), and applies it now', async () => {
		const text = { title: 'Veille du massif', text: 'Disponible · position transmise à 14:31' }
		await expect(applyServiceNotification(text)).resolves.toBe(true)

		expect(serviceNotificationConfig()).toMatchObject(text)
		expect(mockSetConfig).toHaveBeenCalledWith({
			app: { notification: expect.objectContaining({ ...text, channelId: 'mission' }) },
		})
	})

	it('says so when the SDK refuses the text', async () => {
		mockSetConfig.mockRejectedValueOnce(new Error('not ready'))
		await expect(applyServiceNotification({ title: 'a', text: 'b' })).resolves.toBe(false)
	})
})
