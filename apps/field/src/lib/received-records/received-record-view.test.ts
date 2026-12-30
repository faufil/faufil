import {
	type SmsRecordInput,
	decodeDepositedSmsRecord,
	encodeSmsRecord,
	utf8Encode,
} from '@faufil/domain'

import {
	type MapMoyen,
	type RosterIdentity,
	receivedMessageItems,
	withReceivedPositions,
} from './received-record-view'
import { type ReadReceivedRecord, receivedRecordKey } from './received-records'

const OPERATION = '0192f7b2-0000-4000-8000-000000000001'
const SACHA = 'aaaaaaaa-0000-4000-8000-000000000001'
const VAL = 'aaaaaaaa-0000-4000-8000-000000000002'
const AT = new Date('2026-12-30T10:00:00Z')
const UNKNOWN = 'Équipier inconnu'

function received(
	input: Partial<SmsRecordInput> = {},
	state: ReadReceivedRecord['state'] = 'kept',
): ReadReceivedRecord {
	const bytes = encodeSmsRecord(
		{
			userId: SACHA,
			assetId: VAL,
			at: AT,
			position: { lat: 45, lon: 6, accuracyMeters: 8 },
			...input,
		},
		OPERATION,
		utf8Encode('key'),
	)
	const record = decodeDepositedSmsRecord(Buffer.from(bytes).toString('base64url'))
	if (!record) throw new Error('fixture')
	const key = receivedRecordKey(record)
	return { key, operationId: OPERATION, channel: { kind: 'sms' }, receivedAt: 0, state, record }
}

const roster: RosterIdentity[] = [
	{ userId: SACHA, userName: 'Sacha', assetId: VAL, assetName: 'VSAV 1', teamName: 'Alpha' },
	{ userId: 'me', userName: 'Moi', assetId: 'mine', assetName: 'VL 2', teamName: 'Alpha' },
]

function moyen(lastCapturedAt: string): MapMoyen {
	return {
		assetId: VAL,
		assetName: 'VSAV 1',
		icon: 'Truck',
		color: '#123456',
		lat: 44,
		lon: 5,
		lastCapturedAt,
		statusCode: null,
		teamName: 'Alpha',
	}
}

describe('withReceivedPositions', () => {
	it('moves the Moyen to a newer received position', () => {
		const [shown] = withReceivedPositions(
			[moyen('2026-12-30T09:00:00Z')],
			[received()],
			roster,
			UNKNOWN,
		)
		expect(shown).toMatchObject({ lat: expect.closeTo(45, 4), lastCapturedAt: AT.toISOString() })
	})

	it('leaves the Moyen where it is for an older position', () => {
		const server = moyen('2026-12-30T11:00:00Z')
		expect(withReceivedPositions([server], [received()], roster, UNKNOWN)).toEqual([server])
	})

	it('adds a Moyen the phone does not know, as « Équipier inconnu »', () => {
		const stranger = received({ userId: 'someone', assetId: 'something' })
		const [shown] = withReceivedPositions([], [stranger], roster, UNKNOWN)
		expect(shown).toMatchObject({ assetName: UNKNOWN, icon: 'User', color: '#57504b' })
	})

	it('takes a refused position off the map', () => {
		const server = moyen('2026-12-30T09:00:00Z')
		expect(withReceivedPositions([server], [received({}, 'unverified')], roster, UNKNOWN)).toEqual([
			server,
		])
	})
})

describe('receivedMessageItems', () => {
	const tab = (channel: 'asset' | 'team', myTeamName: string | null) => ({
		channel,
		channels: ['asset', 'team', 'operation'] as const,
		myTeamName,
	})
	const labels = { unknown: UNKNOWN }

	it('shows a teammate of the same Team in « Équipe »', () => {
		const items = receivedMessageItems(
			[received({ message: 'Au col' })],
			roster,
			tab('team', 'Alpha'),
			labels,
		)
		expect(items).toMatchObject([
			{ text: 'Au col', authorName: 'Sacha', received: { channel: 'sms' } },
		])
		expect(
			receivedMessageItems(
				[received({ message: 'Au col' })],
				roster,
				tab('asset', 'Alpha'),
				labels,
			),
		).toEqual([])
	})

	it('shows another Team, or someone unknown, in « Mon moyen »', () => {
		const stranger = received({ userId: 'someone', assetId: 'something', message: 'Qui ?' })
		const items = receivedMessageItems(
			[received({ message: 'Au col' }), stranger],
			roster,
			tab('asset', 'Bravo'),
			labels,
		)
		expect(items.map((item) => item.authorName)).toEqual(['Sacha', UNKNOWN])
	})

	it('keeps a refused message, marked as not verified', () => {
		const refused = received({ message: 'Au col' }, 'unverified')
		const [item] = receivedMessageItems([refused], roster, tab('team', 'Alpha'), labels)
		expect(item?.received).toEqual({ channel: 'sms', unverified: true })
	})
})
