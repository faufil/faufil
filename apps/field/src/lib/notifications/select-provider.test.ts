import type { DeviceChannel } from '@faufil/domain'
import type { PushProvider } from './push-provider'
import { selectProvider } from './select-provider'

function fakeProvider(channel: DeviceChannel, available = true): PushProvider {
	return { channel, isAvailable: () => available, start: () => {}, stop: () => {} }
}

describe('selectProvider', () => {
	it('reports nothing available when no provider is', () => {
		const result = selectProvider([fakeProvider('unifiedpush', false)], ['unifiedpush'])
		expect(result).toEqual({ selected: null, firstAvailable: null })
	})

	it('reports the available provider as firstAvailable when its channel is not announced', () => {
		const apns = fakeProvider('apns')
		const result = selectProvider([apns], ['unifiedpush'])
		expect(result).toEqual({ selected: null, firstAvailable: apns })
	})

	it('selects the first provider that is both available and announced, in list order', () => {
		const first = fakeProvider('unifiedpush')
		const second = fakeProvider('apns')
		const result = selectProvider([first, second], ['unifiedpush', 'apns'])
		expect(result.selected).toBe(first)
	})

	it('skips an unavailable provider in favor of the next available+announced one', () => {
		const first = fakeProvider('unifiedpush', false)
		const second = fakeProvider('apns')
		const result = selectProvider([first, second], ['unifiedpush', 'apns'])
		expect(result.selected).toBe(second)
	})
})
