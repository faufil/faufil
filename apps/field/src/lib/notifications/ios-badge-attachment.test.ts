// The family badge as the thumbnail of a notification the iPhone app displays.
import { copyFile } from '@dr.pogodin/react-native-fs'
import { Platform } from 'react-native'

import { iosBadgeAttachment } from './ios-badge-attachment'

const mockCopy = copyFile as jest.Mock
const previousOS = Platform.OS

afterEach(() => {
	Platform.OS = previousOS
	mockCopy.mockReset()
})

describe('iosBadgeAttachment', () => {
	it('copies the bundled badge to a new file, since iOS moves the one it is given', async () => {
		const first = await iosBadgeAttachment('sos')
		const second = await iosBadgeAttachment('sos')
		expect(mockCopy).toHaveBeenCalledWith('/bundle/notification_badge_sos.png', first)
		expect(first).toMatch(/^\/tmp\/notification_badge_sos-.+\.png$/)
		expect(second).not.toBe(first)
	})

	it('takes the clock for an Urgent that is not a message', async () => {
		expect(await iosBadgeAttachment('urgent', { clock: true })).toMatch(
			/notification_badge_urgent_clock-/,
		)
	})

	// The mockup shows the author on the left, not a badge on the right.
	it('gives a Message no badge', async () => {
		expect(await iosBadgeAttachment('message')).toBeUndefined()
		expect(mockCopy).not.toHaveBeenCalled()
	})

	it('shows the notification without a badge when the copy fails', async () => {
		mockCopy.mockRejectedValueOnce(new Error('ENOENT'))
		expect(await iosBadgeAttachment('destination')).toBeUndefined()
	})

	it('does nothing on Android, which has its own badge', async () => {
		Platform.OS = 'android'
		expect(await iosBadgeAttachment('sos')).toBeUndefined()
		expect(mockCopy).not.toHaveBeenCalled()
	})
})
