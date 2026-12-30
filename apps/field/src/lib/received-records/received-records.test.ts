import {
	type RecordChannel,
	type SmsRecordInput,
	decodeDepositedSmsRecord,
	encodeSmsRecord,
	smsDepositRefusalSchema,
	utf8Encode,
} from '@faufil/domain'

import {
	RECEIVED_RECORD_MAX_AGE_MS,
	REFUSAL_EFFECTS,
	type StoredReceivedRecord,
	addReceivedRecord,
	applyDepositResults,
	nextDepositBatch,
	purgeExpiredRecords,
	receivedRecordKey,
} from './received-records'

const OPERATION = '0192f7b2-0000-4000-8000-000000000001'
const SMS: RecordChannel = { kind: 'sms' }
const BEACON: RecordChannel = { kind: 'beacon', connectorType: 'meshcore', hops: 1 }

function recordOf(input: Partial<SmsRecordInput> = {}) {
	const bytes = encodeSmsRecord(
		{
			userId: 'person-sacha',
			assetId: 'asset-valcroissant',
			at: new Date('2026-12-30T10:00:00Z'),
			position: { lat: 44.73912, lon: 5.4221, accuracyMeters: 8 },
			...input,
		},
		OPERATION,
		utf8Encode('key'),
	)
	const record = decodeDepositedSmsRecord(Buffer.from(bytes).toString('base64url'))
	if (!record) throw new Error('fixture')
	return record
}

function stored(
	input: Partial<SmsRecordInput> = {},
	extra: Partial<StoredReceivedRecord> = {},
): StoredReceivedRecord {
	return {
		key: receivedRecordKey(recordOf(input)),
		operationId: OPERATION,
		channel: SMS,
		receivedAt: 1_000,
		state: 'kept',
		...extra,
	}
}

describe('received records', () => {
	it('keeps the same record once, even when a second channel brings it', () => {
		const record = recordOf()
		const first = addReceivedRecord([], stored(), record)
		const again = addReceivedRecord(first.records, stored({}, { channel: BEACON }), record)
		expect(first.added).toBe(true)
		expect(again.added).toBe(false)
		expect(again.records).toEqual(first.records)
	})

	it('rings for a SOS attempt once, even when it comes back in a later record', () => {
		const sos = { sosAttemptId: 'attempt-1' }
		const first = addReceivedRecord([], stored(sos), recordOf(sos))
		const later = { ...sos, at: new Date('2026-12-30T10:05:00Z') }
		const second = addReceivedRecord(first.records, stored(later), recordOf(later))
		expect(first.newSos).toBe(true)
		expect(second).toMatchObject({ added: true, newSos: false })
	})

	it('forgets a record after 7 days', () => {
		const records = [stored({}, { receivedAt: 0 })]
		expect(purgeExpiredRecords(records, RECEIVED_RECORD_MAX_AGE_MS - 1)).toHaveLength(1)
		expect(purgeExpiredRecords(records, RECEIVED_RECORD_MAX_AGE_MS)).toHaveLength(0)
	})

	it('deposits a SOS first, 30 records at most, one channel per call', () => {
		const positions = Array.from({ length: 35 }, (_, minute) =>
			stored({ at: new Date(Date.UTC(2026, 11, 30, 9, minute)) }, { receivedAt: minute }),
		)
		const sos = stored({ sosAttemptId: 'attempt-1' }, { receivedAt: 99 })
		const byBeacon = stored({ message: 'Par la balise' }, { channel: BEACON, receivedAt: 0 })
		const batch = nextDepositBatch([...positions, byBeacon, sos], OPERATION)
		expect(batch).toHaveLength(30)
		expect(batch[0]?.key).toBe(sos.key)
		expect(batch.every((entry) => entry.channel.kind === 'sms')).toBe(true)
	})

	it('leaves out what the server already refused, and other Operations', () => {
		const refused = stored({ message: 'Refusé' }, { state: 'unverified' })
		const elsewhere = stored({}, { operationId: 'another' })
		expect(nextDepositBatch([refused, elsewhere], OPERATION)).toEqual([])
	})

	it('lets go of what the server has: accepted, known or older', () => {
		const batch = [stored(), stored({ message: 'Bien reçu' }), stored({ message: 'Vieux' })]
		const results = (['accepted', 'known', 'older'] as const).map((status, index) => ({
			index,
			status,
			reason: null,
		}))
		expect(applyDepositResults(batch, batch, results)).toEqual([])
	})

	it.each(smsDepositRefusalSchema.options)('gives the refusal « %s » its effect', (reason) => {
		const refused = stored({ message: 'Refusé' })
		const sameOperation = stored({ message: 'Autre fiche' })
		const records = applyDepositResults(
			[refused, sameOperation],
			[refused],
			[{ index: 0, status: 'refused', reason }],
		)
		const effect = REFUSAL_EFFECTS[reason]
		if (effect === 'forget') expect(records).toEqual([sameOperation])
		if (effect === 'unverified') {
			expect(records).toEqual([{ ...refused, state: 'unverified' }, sameOperation])
		}
		if (effect === 'closeOperation') expect(records).toEqual([])
	})
})
