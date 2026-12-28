import { createApnsProvider } from './apns'
import type { ApnsRegistrar } from './apns-native'
import type { PushProviderHandlers } from './push-provider'

function fakeRegistrar(token: Promise<string>) {
	const tokenListeners = new Set<(token: string) => void>()
	const messageListeners = new Set<(payload: Record<string, unknown>) => void>()
	const registrar: ApnsRegistrar = {
		requestToken: jest.fn(() => token),
		onToken: jest.fn((next) => {
			tokenListeners.add(next)
			return () => tokenListeners.delete(next)
		}),
		onMessage: jest.fn((next) => {
			messageListeners.add(next)
			return () => messageListeners.delete(next)
		}),
	}
	return {
		registrar,
		emit: (next: string) => {
			for (const listener of tokenListeners) listener(next)
		},
		push: (payload: Record<string, unknown>) => {
			for (const listener of messageListeners) listener(payload)
		},
	}
}

function handlers(): PushProviderHandlers & { onAddress: jest.Mock; onMessage: jest.Mock } {
	return { onAddress: jest.fn(), onAddressRevoked: jest.fn(), onMessage: jest.fn() }
}

const flush = () => new Promise((resolve) => setImmediate(resolve))

describe('apnsProvider', () => {
	it('is unavailable without the native module', () => {
		expect(createApnsProvider(() => null).isAvailable()).toBe(false)
	})

	it('registers the token iOS gives', async () => {
		const { registrar } = fakeRegistrar(Promise.resolve('aa11'))
		const provider = createApnsProvider(() => registrar)
		const h = handlers()

		expect(provider.channel).toBe('apns')
		expect(provider.isAvailable()).toBe(true)
		provider.start(h)
		await flush()

		expect(h.onAddress).toHaveBeenCalledTimes(1)
		expect(h.onAddress).toHaveBeenCalledWith('aa11')
	})

	it('registers a new token when it changes, once per token', async () => {
		const { registrar, emit } = fakeRegistrar(Promise.resolve('aa11'))
		const h = handlers()
		createApnsProvider(() => registrar).start(h)
		await flush()

		emit('aa11')
		emit('bb22')
		emit('bb22')

		expect(h.onAddress.mock.calls).toEqual([['aa11'], ['bb22']])
	})

	it('listens before asking, so a token that arrives first is not lost', async () => {
		const { registrar, emit } = fakeRegistrar(new Promise(() => {}))
		const h = handlers()
		createApnsProvider(() => registrar).start(h)
		emit('cc33')
		await flush()

		expect(h.onAddress).toHaveBeenCalledWith('cc33')
	})

	// App in the foreground: the payload goes through `startPush` like an Android push, so the
	// dedup and the open-tab rule apply. App in the background or closed, iOS draws it alone.
	it('hands a foreground push to startPush as JSON', async () => {
		const { registrar, push } = fakeRegistrar(Promise.resolve('aa11'))
		const h = handlers()
		createApnsProvider(() => registrar).start(h)
		const payload = { code: 'MESSAGE_SENT', target: 'Messages', collapseKey: 'message-1' }
		push(payload)

		expect(h.onMessage).toHaveBeenCalledTimes(1)
		expect(JSON.parse(h.onMessage.mock.calls[0][0])).toEqual(payload)
	})

	// usePushNotifications starts push again when its effect re-runs (a language change).
	it('drops the previous listeners when started again', async () => {
		const { registrar, push } = fakeRegistrar(Promise.resolve('aa11'))
		const provider = createApnsProvider(() => registrar)
		const first = handlers()
		const second = handlers()
		provider.start(first)
		provider.start(second)
		push({ code: 'MESSAGE_SENT' })

		expect(first.onMessage).not.toHaveBeenCalled()
		expect(second.onMessage).toHaveBeenCalledTimes(1)
	})

	it('registers nothing when iOS refuses a token', async () => {
		const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
		const { registrar } = fakeRegistrar(Promise.reject(new Error('no aps-environment')))
		const h = handlers()
		createApnsProvider(() => registrar).start(h)
		await flush()

		expect(h.onAddress).not.toHaveBeenCalled()
		expect(warn).toHaveBeenCalled()
		warn.mockRestore()
	})
})
