import { describe, expect, it } from 'vitest'

import type { ReportByNodeInput } from '@faufil/domain'
import {
	type MeshtasticPositionFrame,
	type MeshtasticSource,
	createReportBuffer,
	meshtasticFrameToReport,
	nodeNumToNodeId,
	startMeshtasticSerialBridge,
} from './meshtastic-serial'

describe('nodeNumToNodeId', () => {
	it('formats the numeric node id as the canonical !8-hex string', () => {
		expect(nodeNumToNodeId(0x0a1b2c3d)).toBe('!0a1b2c3d')
		expect(nodeNumToNodeId(0x1)).toBe('!00000001')
		// A high node number that would be negative as a signed int is treated as unsigned.
		expect(nodeNumToNodeId(0xffffffff & 0xffffffff)).toBe('!ffffffff')
	})
})

describe('meshtasticFrameToReport', () => {
	const receivedAt = new Date('2026-01-01T00:00:00Z')

	it('maps a decoded position frame to a reportByNode input', () => {
		const frame: MeshtasticPositionFrame = {
			nodeNum: 0x0a1b2c3d,
			latitudeI: 488_500_000, // 48.85°
			longitudeI: 23_500_000, // 2.35°
			timeSeconds: 1_767_225_600, // 2026-01-01T00:00:00Z
			batteryLevel: 82,
			firmwareVersion: '2.3.1',
		}
		expect(meshtasticFrameToReport(frame, receivedAt)).toEqual({
			nodeId: '!0a1b2c3d',
			lat: 48.85,
			lon: 2.35,
			batteryLevel: 82,
			firmwareVersion: '2.3.1',
			capturedAt: new Date('2026-01-01T00:00:00Z'),
		})
	})

	it('falls back to the receipt time when the frame carries no position time', () => {
		const report = meshtasticFrameToReport(
			{ nodeNum: 1, latitudeI: 100_000_000, longitudeI: 100_000_000 },
			receivedAt,
		)
		expect(report?.capturedAt).toEqual(receivedAt)
		expect(report?.batteryLevel).toBeNull()
	})

	it('drops a frame with no usable fix (0/0 null island or non-finite)', () => {
		expect(
			meshtasticFrameToReport({ nodeNum: 1, latitudeI: 0, longitudeI: 0 }, receivedAt),
		).toBeNull()
		expect(
			meshtasticFrameToReport({ nodeNum: 1, latitudeI: Number.NaN, longitudeI: 0 }, receivedAt),
		).toBeNull()
	})
})

describe('createReportBuffer', () => {
	function report(nodeId: string): ReportByNodeInput {
		return { nodeId, lat: 1, lon: 1, capturedAt: new Date() }
	}

	it('auto-flushes once it reaches maxBatch', () => {
		const flushed: ReportByNodeInput[][] = []
		const buffer = createReportBuffer({ maxBatch: 2, onFlush: (r) => flushed.push(r) })
		buffer.add(report('a'))
		expect(flushed).toHaveLength(0)
		buffer.add(report('b')) // hits maxBatch → flush
		expect(flushed).toHaveLength(1)
		expect(flushed[0].map((r) => r.nodeId)).toEqual(['a', 'b'])
		expect(buffer.size()).toBe(0)
	})

	it('flushes the remainder on demand and never emits an empty batch', () => {
		const flushed: ReportByNodeInput[][] = []
		const buffer = createReportBuffer({ maxBatch: 50, onFlush: (r) => flushed.push(r) })
		buffer.flush() // empty → no-op
		buffer.add(report('a'))
		buffer.flush()
		expect(flushed).toEqual([[expect.objectContaining({ nodeId: 'a' })]])
	})
})

describe('startMeshtasticSerialBridge', () => {
	function fakeSource() {
		let frameHandler: ((frame: MeshtasticPositionFrame) => void) | undefined
		let disconnectHandler: (() => void) | undefined
		const source: MeshtasticSource = {
			onPositionFrame: (h) => {
				frameHandler = h
				return () => {
					frameHandler = undefined
				}
			},
			onDisconnect: (h) => {
				disconnectHandler = h
				return () => {
					disconnectHandler = undefined
				}
			},
		}
		return {
			source,
			emit: (frame: MeshtasticPositionFrame) => frameHandler?.(frame),
			disconnect: () => disconnectHandler?.(),
		}
	}

	const frame = (nodeNum: number): MeshtasticPositionFrame => ({
		nodeNum,
		latitudeI: 488_500_000,
		longitudeI: 23_500_000,
	})

	it('maps + batches incoming frames and pushes them via sendBatch on the flush tick', () => {
		const fake = fakeSource()
		const batches: ReportByNodeInput[][] = []
		let tick: (() => void) | undefined
		const bridge = startMeshtasticSerialBridge({
			source: fake.source,
			sendBatch: async (reports) => {
				batches.push(reports)
			},
			setInterval: (fn) => {
				tick = fn
				return 0
			},
			clearInterval: () => {},
		})

		fake.emit(frame(0x1))
		fake.emit(frame(0x2))
		expect(batches).toHaveLength(0) // buffered, not yet flushed
		tick?.() // periodic flush fires
		expect(batches).toHaveLength(1)
		expect(batches[0].map((r) => r.nodeId)).toEqual(['!00000001', '!00000002'])
		bridge.stop()
	})

	it('flushes pending frames on USB disconnect so none are stranded', () => {
		const fake = fakeSource()
		const batches: ReportByNodeInput[][] = []
		startMeshtasticSerialBridge({
			source: fake.source,
			sendBatch: async (reports) => {
				batches.push(reports)
			},
			setInterval: () => 0,
			clearInterval: () => {},
		})
		fake.emit(frame(0x3))
		fake.disconnect()
		expect(batches).toHaveLength(1)
		expect(batches[0][0].nodeId).toBe('!00000003')
	})

	it('stops cleanly: detaches, flushes the remainder, and ignores later frames', () => {
		const fake = fakeSource()
		const batches: ReportByNodeInput[][] = []
		const bridge = startMeshtasticSerialBridge({
			source: fake.source,
			sendBatch: async (reports) => {
				batches.push(reports)
			},
			setInterval: () => 0,
			clearInterval: () => {},
		})
		fake.emit(frame(0x4))
		bridge.stop() // flushes the pending frame
		expect(batches).toHaveLength(1)
		fake.emit(frame(0x5)) // detached → ignored
		expect(batches).toHaveLength(1)
	})
})
