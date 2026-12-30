const mockLog = jest.fn()
jest.mock('./diagnostic-log', () => ({
	logDiagnosticEvent: (...args: unknown[]) => mockLog(...args),
}))

import { logInterfaceMount } from './interface-mount-log'

function lines(): string[] {
	return mockLog.mock.calls.map(([level, message]) => `${level} ${message}`)
}

beforeEach(() => mockLog.mockClear())

test('logs one mount and its unmount with the same label', () => {
	const unmount = logInterfaceMount()
	unmount()

	const [mounted, unmounted] = lines()
	const label = mounted?.match(/\(([a-z0-9]+-\d+),/)?.[1]
	expect(mounted).toBe(`info Interface : montée (${label}, 1 en cours)`)
	expect(unmounted).toBe(`info Interface : démontée (${label}, 0 en cours)`)
})

test('warns when a second interface mounts before the first one unmounts', () => {
	const first = logInterfaceMount()
	const second = logInterfaceMount()
	second()
	first()

	expect(lines().map((line) => line.replace(/\([a-z0-9]+-\d+, /, '('))).toEqual([
		'info Interface : montée (1 en cours)',
		'warn Interface : montée (2 en cours)',
		'info Interface : démontée (1 en cours)',
		'info Interface : démontée (0 en cours)',
	])
})

test('two mounts in the same runtime share the runtime part of the label', () => {
	const first = logInterfaceMount()
	const second = logInterfaceMount()
	second()
	first()

	const labels = lines()
		.filter((line) => line.includes('montée'))
		.map((line) => line.match(/\(([a-z0-9]+)-(\d+),/)?.slice(1))
	expect(labels[0]?.[0]).toBe(labels[1]?.[0])
	expect(Number(labels[1]?.[1])).toBe(Number(labels[0]?.[1]) + 1)
})
