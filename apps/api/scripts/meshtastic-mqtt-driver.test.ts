import { describe, expect, it } from 'vitest'

import {
	type PublicMeshtasticFrame,
	isKnownPublicNode,
	nodeNumToNodeId,
	publicFrameToReport,
	toKnownNodeSet,
} from './meshtastic-mqtt-driver'

describe('nodeNumToNodeId', () => {
	it('formats the node number as the canonical !8-hex string (unsigned)', () => {
		expect(nodeNumToNodeId(0x0a1b2c3d)).toBe('!0a1b2c3d')
		expect(nodeNumToNodeId(1)).toBe('!00000001')
		expect(nodeNumToNodeId(0xffffffff)).toBe('!ffffffff')
	})
})

describe('publicFrameToReport', () => {
	const receivedAt = new Date('2026-02-01T00:00:00Z')

	it('maps a decoded public frame to a reportByNode input', () => {
		const frame: PublicMeshtasticFrame = {
			nodeNum: 0x0a1b2c3d,
			latitudeI: 487_200_000,
			longitudeI: 21_000_000,
			timeSeconds: 1_769_904_000,
			batteryLevel: 64,
		}
		expect(publicFrameToReport(frame, receivedAt)).toEqual({
			nodeId: '!0a1b2c3d',
			lat: 48.72,
			lon: 2.1,
			batteryLevel: 64,
			capturedAt: new Date('2026-02-01T00:00:00Z'),
		})
	})

	it('falls back to the receipt time and null battery when the frame omits them', () => {
		const report = publicFrameToReport(
			{ nodeNum: 2, latitudeI: 100_000_000, longitudeI: 100_000_000 },
			receivedAt,
		)
		expect(report?.capturedAt).toEqual(receivedAt)
		expect(report?.batteryLevel).toBeNull()
	})

	it('drops a frame with no usable fix (0/0 null island or non-finite)', () => {
		expect(publicFrameToReport({ nodeNum: 1, latitudeI: 0, longitudeI: 0 }, receivedAt)).toBeNull()
		expect(
			publicFrameToReport({ nodeNum: 1, latitudeI: Number.NaN, longitudeI: 1 }, receivedAt),
		).toBeNull()
	})
})

describe('discovery filtering', () => {
	it('forwards only frames from discovered (registered + bound) public nodes', () => {
		const known = toKnownNodeSet([{ nodeId: '!aaaa0001' }, { nodeId: '!bbbb0002' }])
		expect(isKnownPublicNode('!aaaa0001', known)).toBe(true)
		expect(isKnownPublicNode('!cccc9999', known)).toBe(false) // not registered → ignored
	})
})
