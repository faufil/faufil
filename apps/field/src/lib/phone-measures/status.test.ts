import { clearMockAsyncStorage } from '../async-storage-fake.test-helpers'

import { NativeModules } from 'react-native'

import { endPhoneMeasures } from './index'
import { nativePhoneMeasures } from './native'
import {
	CURRENT_ROW_MAX_AGE_MS,
	PHONE_MEASURES_LAST_SENT_KEY,
	notePhoneMeasuresSent,
	readPhoneMeasuresStatus,
} from './status'
import { flushPhoneMeasures, resetPhoneMeasuresFlushForTests } from './upload'

import AsyncStorage from '@react-native-async-storage/async-storage'

// What the Diagnostic screen reads, against a fake NativeModules.NavisPhoneMeasures.
const nativeModules = NativeModules as Record<string, unknown>
const NOW = Date.parse('2026-12-28T10:00:00Z')

function rowJson(seq: number, capturedAt: number, extra: Record<string, unknown> = {}) {
	return JSON.stringify({ seq, capturedAt, ...extra })
}

function fakeModule(rows: { seq: number; json: string }[]) {
	let kept = rows
	nativeModules.NavisPhoneMeasures = {
		read: jest.fn(async (limit: number) => kept.slice(0, limit)),
		confirm: jest.fn(async (seq: number) => {
			kept = kept.filter((row) => row.seq > seq)
		}),
		stop: jest.fn(async () => undefined),
		clear: jest.fn(async () => {
			kept = []
		}),
	}
}

beforeEach(async () => {
	resetPhoneMeasuresFlushForTests()
	clearMockAsyncStorage()
	fakeModule([])
	await endPhoneMeasures(true)
})
afterEach(() => {
	nativeModules.NavisPhoneMeasures = undefined
})

describe('readPhoneMeasuresStatus', () => {
	it('counts the rows waiting and reads the state of the newest one', async () => {
		fakeModule([
			{ seq: 0, json: rowJson(0, NOW - 120_000, { batteryLevel: 90 }) },
			{
				seq: 1,
				json: rowJson(1, NOW - 10_000, {
					transport: 'cellular',
					networkType: 13,
					signal: 3,
					batteryLevel: 83,
					powerSaver: false,
					soloOutingActive: true,
				}),
			},
		])
		await expect(readPhoneMeasuresStatus(NOW)).resolves.toEqual({
			lastSentAt: null,
			pending: 2,
			now: {
				network: '4g',
				signal: 3,
				batteryLevel: 83,
				powerSaver: false,
				soloOutingActive: true,
			},
		})
	})

	it('keeps the state of the last row sent once the queue is empty', async () => {
		fakeModule([{ seq: 0, json: rowJson(0, NOW - 5_000, { transport: 'wifi', batteryLevel: 40 }) }])
		const sent = await flushPhoneMeasures({
			native: nativePhoneMeasures,
			send: async () => ({ lastSeq: 0 }),
			now: () => NOW,
		})
		expect(sent).toBe(1)
		const status = await readPhoneMeasuresStatus(NOW)
		expect(status.pending).toBe(0)
		expect(status.lastSentAt).not.toBeNull()
		expect(status.now).toMatchObject({ network: 'wifi', batteryLevel: 40, signal: null })
	})

	it('says nothing about now when the newest row is too old', async () => {
		fakeModule([
			{ seq: 0, json: rowJson(0, NOW - CURRENT_ROW_MAX_AGE_MS - 1, { batteryLevel: 50 }) },
		])
		const status = await readPhoneMeasuresStatus(NOW)
		expect(status.pending).toBe(1)
		expect(status.now).toBeNull()
	})

	it('reads the last send time back after a restart, and forgets it at sign-out', async () => {
		await notePhoneMeasuresSent([], new Date(NOW - 30_000))
		expect(await AsyncStorage.getItem(PHONE_MEASURES_LAST_SENT_KEY)).toBe(String(NOW - 30_000))
		expect((await readPhoneMeasuresStatus(NOW)).lastSentAt).toEqual(new Date(NOW - 30_000))

		await endPhoneMeasures(true)
		expect((await readPhoneMeasuresStatus(NOW)).lastSentAt).toBeNull()
	})

	it('reads nothing without the native module', async () => {
		nativeModules.NavisPhoneMeasures = undefined
		await expect(readPhoneMeasuresStatus(NOW)).resolves.toEqual({
			lastSentAt: null,
			pending: 0,
			now: null,
		})
	})
})
