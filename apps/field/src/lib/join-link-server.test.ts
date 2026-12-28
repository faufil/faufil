import { buildOperationJoinLinkUrl } from '@faufil/domain'
// Which server addresses a join link may send this phone to.
import AsyncStorage from '@react-native-async-storage/async-storage'

import { extractDeepLinkParam } from './deep-link-param'
import {
	canonicalServerUrl,
	isActiveServer,
	isFieldActivityInProgress,
	resolveJoinLinkServer,
} from './join-link-server'

const mockStore = new Map<string, string>()
jest.mock('@react-native-async-storage/async-storage', () => ({
	__esModule: true,
	default: {
		getItem: async (key: string) => mockStore.get(key) ?? null,
		setItem: async (key: string, value: string) => void mockStore.set(key, value),
	},
}))

const mockLoadActiveOperationId = jest.fn()
jest.mock('./active-operation', () => ({
	loadActiveOperationId: () => mockLoadActiveOperationId(),
}))

describe('resolveJoinLinkServer', () => {
	it('takes a public https address as "Mon serveur"', () => {
		expect(resolveJoinLinkServer('https://API.Secours-du-val.example')).toEqual({
			profileId: 'custom',
			address: 'https://api.secours-du-val.example',
			apiUrl: 'https://api.secours-du-val.example',
			host: 'api.secours-du-val.example',
		})
		expect(resolveJoinLinkServer('https://a.example:8443')?.host).toBe('a.example:8443')
	})

	it('takes a local network address as "Boîtier local", plain http allowed', () => {
		expect(resolveJoinLinkServer('http://192.168.1.50:3002')).toEqual({
			profileId: 'offgrid',
			address: 'http://192.168.1.50:3002',
			apiUrl: 'http://192.168.1.50:3002',
			host: '192.168.1.50:3002',
		})
		// No port means the scheme's own, never the dev default the box profile would add.
		expect(resolveJoinLinkServer('http://box.local')?.address).toBe('http://box.local:80')
	})

	it.each([
		['public http', 'http://api.secours-du-val.example'],
		['user info', 'https://a@b.example'],
		['a path', 'https://a.example/api'],
		['a query', 'https://a.example?x=1'],
		['a fragment', 'https://a.example#x'],
		['a space', 'https://a .example'],
		['another scheme', 'ftp://a.example'],
		['no scheme', 'a.example'],
	])('refuses %s', (_label, address) => {
		expect(resolveJoinLinkServer(address)).toBeNull()
	})
})

describe('isActiveServer', () => {
	it('compares after normalization', () => {
		const server = resolveJoinLinkServer('https://a.example') as NonNullable<
			ReturnType<typeof resolveJoinLinkServer>
		>
		expect(isActiveServer(server, 'https://A.example:443')).toBe(true)
		expect(isActiveServer(server, 'https://api.faufil.app')).toBe(false)
		expect(canonicalServerUrl('http://10.0.0.2:80')).toBe('http://10.0.0.2')
	})
})

describe('a link with an address, read by an App Terrain installed before it', () => {
	it('still gives the right id', () => {
		const url = buildOperationJoinLinkUrl('abc123', 'https://api.secours-du-val.example')
		expect(extractDeepLinkParam(url, 'id')).toEqual({ status: 'ok', value: 'abc123' })
	})
})

describe('isFieldActivityInProgress', () => {
	beforeEach(async () => {
		mockStore.clear()
		mockLoadActiveOperationId.mockResolvedValue(null)
	})

	it('is false with nothing running', async () => {
		expect(await isFieldActivityInProgress()).toBe(false)
	})

	it('is true while an Operation is tracked', async () => {
		mockLoadActiveOperationId.mockResolvedValue('op-1')
		expect(await isFieldActivityInProgress()).toBe(true)
	})

	it('is true during a Sortie en solo', async () => {
		await AsyncStorage.setItem('faufil-field-solo-outing', '{"operationId":"op-1"}')
		expect(await isFieldActivityInProgress()).toBe(true)
	})
})
