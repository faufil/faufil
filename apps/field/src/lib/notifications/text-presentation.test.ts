jest.mock('react-native-notify-kit', () => ({
	AndroidStyle: { BIGTEXT: 1 },
	AndroidVisibility: { PRIVATE: 0 },
}))

import { QUIET_IOS_UPDATE, androidTextFields } from './text-presentation'

describe('notification text presentation', () => {
	const text = 'Orage annoncé à 15 h. Redescendez au refuge avant la nuit.'

	it('shows the whole text expanded and hides it on a private lock screen', () => {
		expect(androidTextFields(text)).toEqual({ style: { type: 1, text }, visibility: 0 })
	})

	it('replaces a notification already shown without ringing again', () => {
		expect(androidTextFields(text, true)).toMatchObject({ onlyAlertOnce: true })
		expect(QUIET_IOS_UPDATE.ios).toMatchObject({
			interruptionLevel: 'passive',
			foregroundPresentationOptions: { sound: false, banner: false, list: true },
		})
	})
})
