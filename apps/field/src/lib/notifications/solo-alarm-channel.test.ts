const mockEnsure = jest.fn()
const mockChannelId = jest.fn()
const mockDeleteChannel = jest.fn()
const mockGetTriggers = jest.fn()
const mockGetDisplayed = jest.fn()

jest.mock('react-native-notify-kit', () => ({
	__esModule: true,
	default: {
		deleteChannel: (...args: unknown[]) => mockDeleteChannel(...args),
		getTriggerNotifications: (...args: unknown[]) => mockGetTriggers(...args),
		getDisplayedNotifications: (...args: unknown[]) => mockGetDisplayed(...args),
	},
}))

import { NativeModules, Platform } from 'react-native'

import {
	ensureNativeAlarmChannel,
	nativeAlarmChannelId,
	pruneOldAlarmChannels,
} from './solo-alarm-channel'

describe('solo alarm channel', () => {
	const previous = Platform.OS

	beforeEach(() => {
		jest.clearAllMocks()
		Platform.OS = 'android'
		mockGetTriggers.mockResolvedValue([])
		mockGetDisplayed.mockResolvedValue([])
		NativeModules.NavisAlarmChannel = { ensure: mockEnsure, channelId: mockChannelId }
	})
	afterAll(() => {
		Platform.OS = previous
	})

	it('takes the channel id from the native module', async () => {
		mockEnsure.mockResolvedValue('solo-alarm-v2')
		mockChannelId.mockResolvedValue('solo-alarm-v2-dnd')
		await expect(ensureNativeAlarmChannel('Alarme')).resolves.toBe('solo-alarm-v2')
		expect(mockEnsure).toHaveBeenCalledWith('Alarme')
		await expect(nativeAlarmChannelId()).resolves.toBe('solo-alarm-v2-dnd')
	})

	it('answers null without the native module, and on iOS', async () => {
		NativeModules.NavisAlarmChannel = undefined
		await expect(ensureNativeAlarmChannel('Alarme')).resolves.toBeNull()
		Platform.OS = 'ios'
		await expect(nativeAlarmChannelId()).resolves.toBeNull()
	})

	it('removes the replaced channels, keeping one a pending trigger still rings on', async () => {
		mockGetTriggers.mockResolvedValue([
			{ notification: { android: { channelId: 'solo-alarm-v2' } } },
		])
		await pruneOldAlarmChannels('solo-alarm-v2-dnd')
		expect(mockDeleteChannel.mock.calls).toEqual([['solo-alarm']])
	})

	it('keeps the channel an alarm is ringing on', async () => {
		mockGetDisplayed.mockResolvedValue([
			{ notification: { android: { channelId: 'solo-alarm-v2' } } },
		])
		await pruneOldAlarmChannels('solo-alarm-v2-dnd')
		expect(mockDeleteChannel.mock.calls).toEqual([['solo-alarm']])
	})

	it('removes nothing on the fallback channel', async () => {
		await pruneOldAlarmChannels('solo-alarm')
		expect(mockDeleteChannel).not.toHaveBeenCalled()
	})
})
