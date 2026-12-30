const mockLog = jest.fn()
jest.mock('./diagnostic-log', () => ({
	logDiagnosticEvent: (...args: unknown[]) => mockLog(...args),
}))

import { logConnectivity } from './connectivity-log'

describe('logConnectivity', () => {
	it('writes each change once, with the network type only', () => {
		logConnectivity(true, 'wifi')
		logConnectivity(true, 'wifi')
		logConnectivity(false, 'none')
		logConnectivity(true, 'cellular')
		expect(mockLog.mock.calls).toEqual([
			['info', '[network] online (wifi)'],
			['info', '[network] offline (none)'],
			['info', '[network] online (cellular)'],
		])
	})
})
