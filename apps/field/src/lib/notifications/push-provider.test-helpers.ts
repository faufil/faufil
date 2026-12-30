import type { PushProviderHandlers } from './push-provider'

// Every provider handler as a jest mock, for the provider tests.
export const mockHandlers = () =>
	({
		onAddress: jest.fn(),
		onAddressRevoked: jest.fn(),
		onMessage: jest.fn(),
		onError: jest.fn(),
		onUnavailable: jest.fn(),
	}) satisfies PushProviderHandlers
