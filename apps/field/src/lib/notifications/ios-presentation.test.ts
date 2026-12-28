import { Platform } from 'react-native'

import { iosPresentation } from './ios-presentation'

const previousOS = Platform.OS

afterEach(() => {
	Platform.OS = previousOS
})

// App open on iPhone, no system banner over the SOS: the app draws its own message.
// Each family its interruption level and sound; an Information never makes a sound.
describe('iosPresentation', () => {
	const foreground = (sound: boolean) => ({
		alert: false,
		banner: false,
		list: true,
		sound,
		badge: true,
	})

	it('asks iOS for the sound, the badge and the list, not the banner', () => {
		expect(iosPresentation('message')).toEqual({
			ios: {
				interruptionLevel: 'active',
				sound: 'faufil_message.wav',
				foregroundPresentationOptions: foreground(true),
			},
		})
	})

	it.each([
		['sos', 'timeSensitive', 'faufil_sos.wav'],
		['urgent', 'timeSensitive', 'faufil_urgent.wav'],
		['destination', 'active', 'faufil_destination.wav'],
	] as const)('%s: %s with its own sound', (family, level, sound) => {
		expect(iosPresentation(family).ios).toMatchObject({ interruptionLevel: level, sound })
	})

	it('shows an Information without a sound', () => {
		const { ios } = iosPresentation('information')
		expect(ios).toEqual({
			interruptionLevel: 'passive',
			foregroundPresentationOptions: foreground(false),
		})
	})

	it('puts the badge as the thumbnail when there is one', () => {
		expect(iosPresentation('sos', '/tmp/notification_badge_sos-1.png').ios?.attachments).toEqual([
			{ url: '/tmp/notification_badge_sos-1.png' },
		])
		expect(iosPresentation('sos').ios).not.toHaveProperty('attachments')
	})

	it('adds nothing on Android', () => {
		Platform.OS = 'android'
		expect(iosPresentation('sos')).toEqual({})
	})
})
