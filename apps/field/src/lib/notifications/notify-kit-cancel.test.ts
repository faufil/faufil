const mockCancelDisplayed = jest.fn(async (_ids: string[]) => {})
jest.mock('react-native-notify-kit', () => ({
	__esModule: true,
	default: {
		getDisplayedNotifications: async () => [
			{ id: 'n1', notification: { data: { family: 'information' } } },
			{ id: 'n2', notification: { data: { family: 'sos' } } },
			{ id: 'n3', notification: {} },
		],
		cancelDisplayedNotifications: (ids: string[]) => mockCancelDisplayed(ids),
	},
}))

import { cancelDisplayedWhere } from './notify-kit-cancel'

// The iPhone's clear-on-open removes only what its predicate picks.
it('cancels the displayed notifications the predicate picks, and only those', async () => {
	await cancelDisplayedWhere((data) => data.family === 'information')
	expect(mockCancelDisplayed).toHaveBeenCalledWith(['n1'])
})

it('asks nothing when none is picked', async () => {
	mockCancelDisplayed.mockClear()
	await cancelDisplayedWhere(() => false)
	expect(mockCancelDisplayed).not.toHaveBeenCalled()
})
