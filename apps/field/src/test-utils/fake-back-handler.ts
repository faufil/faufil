import { BackHandler } from 'react-native'

// Jest runs as iOS, where `BackHandler` does nothing. This stands in for the
// Android one: listeners are called last registered first, until one returns true.
// `pressBack()` returns false when nobody handled the press, which on a phone closes
// the app.
export function installFakeBackHandler(): { pressBack: () => boolean } {
	const listeners: Array<() => boolean | null | undefined> = []
	jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, listener) => {
		const entry = listener as () => boolean | null | undefined
		listeners.push(entry)
		return {
			remove: () => {
				const index = listeners.lastIndexOf(entry)
				if (index !== -1) listeners.splice(index, 1)
			},
		}
	})
	return {
		pressBack: () => {
			for (const listener of [...listeners].reverse()) {
				if (listener()) return true
			}
			return false
		},
	}
}
