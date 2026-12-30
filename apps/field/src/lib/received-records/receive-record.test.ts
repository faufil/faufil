const mockStore = new Map<string, string>()
jest.mock('@react-native-async-storage/async-storage', () => ({
	__esModule: true,
	default: {
		getItem: async (key: string) => mockStore.get(key) ?? null,
		setItem: async (key: string, value: string) => {
			mockStore.set(key, value)
		},
		removeItem: async (key: string) => {
			mockStore.delete(key)
		},
	},
}))

let mockActiveOperation: string | null = null
jest.mock('../active-operation', () => ({
	loadActiveOperationId: async () => mockActiveOperation,
}))
const mockDisplay = jest.fn(async (_notification: unknown) => undefined)
jest.mock('../notifications', () => ({
	displayFamilyNotification: (notification: unknown) => mockDisplay(notification),
}))
jest.mock('../language', () => ({ loadStoredLanguage: async () => 'fr' }))

import {
	type SmsDepositResult,
	type SmsRecordInput,
	encodeSmsRecord,
	smsShortId,
	utf8Encode,
} from '@faufil/domain'

import type { OutboxTrpcClient } from '../outbox-send'
import { nextToSend } from '../poi-outbox'
import type { OutboxEntry } from '../poi-outbox'
import {
	loadPersistedPoiOutbox,
	readPoiOutbox,
	resetPoiOutboxState,
	writePoiOutbox,
} from '../poi-outbox-store'
import { depositReceivedRecords } from './deposit'
import { type ReceivedRecordInput, receiveRecord } from './receive-record'
import { loadReceivedRecords, resetReceivedRecordsState } from './received-records-store'

const OPERATION = '0192f7b2-0000-4000-8000-000000000001'
const SECRET_TEXT = 'Blessé au genou au col'
const LAT = 44.73912

function input(record: Partial<SmsRecordInput> = {}, operationId = OPERATION): ReceivedRecordInput {
	const bytes = encodeSmsRecord(
		{
			userId: 'person-sacha',
			assetId: 'asset-valcroissant',
			at: new Date('2026-12-30T10:00:00Z'),
			position: { lat: LAT, lon: 5.4221, accuracyMeters: 8 },
			...record,
		},
		operationId,
		utf8Encode('key'),
	)
	return {
		operationShortId: smsShortId(operationId),
		bytes,
		channel: { kind: 'sms' },
		receivedAt: new Date(),
	}
}

function clientAnswering(answer: (records: string[]) => Promise<SmsDepositResult[]>) {
	const mutate = jest.fn(({ records }: { records: string[] }) => answer(records))
	return { mutate, client: { sms: { depositRecords: { mutate } } } as unknown as OutboxTrpcClient }
}

const accepted = (records: string[]): Promise<SmsDepositResult[]> =>
	Promise.resolve(
		records.map((_, index) => ({
			index,
			status: 'accepted' as const,
			reason: null,
			alertId: null,
			messageId: null,
		})),
	)

// What an app relaunch does: memory goes, storage stays.
function relaunch(): void {
	resetReceivedRecordsState()
	resetPoiOutboxState()
}

beforeEach(() => {
	mockStore.clear()
	mockActiveOperation = OPERATION
	mockDisplay.mockClear()
	relaunch()
})

describe('receiveRecord', () => {
	it('keeps a record across a relaunch and queues its deposit', async () => {
		expect(await receiveRecord(input({ message: SECRET_TEXT }))).toBe('kept')
		relaunch()
		expect(await loadReceivedRecords()).toHaveLength(1)
		const outbox = await loadPersistedPoiOutbox()
		expect(outbox.map((entry) => entry.kind)).toEqual(['records-deposit'])
	})

	it('refuses a damaged record and one from another Operation', async () => {
		const damaged = input()
		expect(await receiveRecord({ ...damaged, bytes: damaged.bytes.slice(0, 10) })).toBe('corrupt')
		const elsewhere = input({}, '0192f7b2-0000-4000-8000-000000000002')
		expect(await receiveRecord(elsewhere)).toBe('otherOperation')
		mockActiveOperation = null
		expect(await receiveRecord(input())).toBe('otherOperation')
		expect(await loadReceivedRecords()).toEqual([])
	})

	it('changes nothing for the same record received twice', async () => {
		await receiveRecord(input())
		const beacon = { ...input(), channel: { kind: 'beacon', connectorType: 'meshcore', hops: 2 } }
		expect(await receiveRecord(beacon as ReceivedRecordInput)).toBe('duplicate')
		expect(await loadReceivedRecords()).toHaveLength(1)
		expect(readPoiOutbox()).toHaveLength(1)
	})

	it('rings for a SOS without saying the Coordination knows', async () => {
		await receiveRecord(input({ sosAttemptId: 'attempt-1' }))
		expect(mockDisplay).toHaveBeenCalledTimes(1)
		expect(mockDisplay.mock.calls[0]?.[0]).toMatchObject({
			family: 'sos',
			title: 'SOS · Équipier inconnu',
			body: 'Reçu par SMS. Pas encore transmis à la Coordination.',
		})
	})

	it('puts a received SOS before the rest of the queue', async () => {
		const older: OutboxEntry = {
			id: 'status-1',
			kind: 'asset-set-status',
			operationId: OPERATION,
			statusId: 'status',
			createdAt: 1,
			status: 'pending',
			attempts: 0,
		}
		await writePoiOutbox([older])
		await receiveRecord(input({ sosAttemptId: 'attempt-1' }))
		expect(nextToSend(readPoiOutbox())).toMatchObject({ kind: 'records-deposit', sos: true })
	})

	it('deposits 30 records a call, then lets them go', async () => {
		for (let minute = 0; minute < 31; minute++) {
			await receiveRecord(input({ at: new Date(Date.UTC(2026, 11, 30, 9, minute)) }))
		}
		const { mutate, client } = clientAnswering(accepted)
		await depositReceivedRecords(client, OPERATION)
		expect(mutate.mock.calls.map(([call]) => call.records.length)).toEqual([30, 1])
		expect(await loadReceivedRecords()).toEqual([])
	})

	it('keeps the records when the network drops during the deposit', async () => {
		await receiveRecord(input())
		const { client } = clientAnswering(() =>
			Promise.reject(new TypeError('Network request failed')),
		)
		await expect(depositReceivedRecords(client, OPERATION)).rejects.toThrow()
		relaunch()
		expect(await loadReceivedRecords()).toHaveLength(1)
	})

	it('writes nothing of the record to the logs', async () => {
		const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((level) =>
			jest.spyOn(console, level).mockImplementation(() => undefined),
		)
		mockDisplay.mockRejectedValueOnce(new Error('no channel'))
		await receiveRecord(input({ message: SECRET_TEXT, sosAttemptId: 'attempt-1' }))
		await receiveRecord({ ...input(), bytes: new Uint8Array([1, 2, 3]) })
		const { client } = clientAnswering(() => Promise.reject(new Error('down')))
		await depositReceivedRecords(client, OPERATION).catch(() => undefined)
		const logged = JSON.stringify(spies.flatMap((spy) => spy.mock.calls))
		const [kept] = await loadReceivedRecords()
		expect(logged).not.toContain(SECRET_TEXT)
		expect(logged).not.toContain(String(LAT).slice(0, 5))
		expect(logged).not.toContain(kept?.key.slice(0, 12))
		for (const spy of spies) spy.mockRestore()
	})
})
