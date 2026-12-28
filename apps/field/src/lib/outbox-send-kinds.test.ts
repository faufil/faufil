import { type OutboxTrpcClient, sendOutboxEntry } from './outbox-send'
import type { OutboxEntry } from './poi-outbox'

// Every kind of write, SOS and Check-in included, reaches its own procedure with
// the id fixed before the first attempt (so a resend is the same row) and, where the
// server keeps one, the time of the gesture rather than the time of delivery.

const PROCEDURES = [
	'poi.create',
	'asset.setMyStatus',
	'poiAssignment.markArrived',
	'poiAssignment.acknowledge',
	'poiAssignment.unassign',
	'poiAssignment.assign',
	'alert.raiseSos',
	'soloOuting.checkIn',
	'soloOuting.end',
	'message.send',
] as const

type Procedure = (typeof PROCEDURES)[number]

function fakeClient() {
	const calls: { procedure: Procedure; input: unknown }[] = []
	const client: Record<string, Record<string, { mutate: (input: unknown) => Promise<void> }>> = {}
	for (const procedure of PROCEDURES) {
		const [router, name] = procedure.split('.') as [string, string]
		client[router] ??= {}
		client[router][name] = {
			mutate: async (input) => {
				calls.push({ procedure, input })
			},
		}
	}
	return { client: client as unknown as OutboxTrpcClient, calls }
}

const base = { operationId: 'op-1', createdAt: 1000, status: 'pending', attempts: 0 } as const
const answeredAt = new Date('2026-12-25T10:00:00Z').getTime()

const cases: [OutboxEntry, Procedure, Record<string, unknown>][] = [
	[
		{
			...base,
			id: 'poi-id',
			kind: 'poi-create',
			payload: { name: 'PMA', poiTypeId: 'type-1', lat: 48.85, lon: 2.35, dangerous: false },
			icon: 'Flag',
			color: '#1d4ed8',
		},
		'poi.create',
		{ id: 'poi-id', operationId: 'op-1', name: 'PMA', poiTypeId: 'type-1', lat: 48.85, lon: 2.35 },
	],
	[
		{ ...base, id: 'entry', kind: 'asset-set-status', statusId: 'status-1' },
		'asset.setMyStatus',
		{ operationId: 'op-1', statusId: 'status-1' },
	],
	[
		{ ...base, id: 'entry', kind: 'poi-mark-arrived', poiAssignmentId: 'pa-1', detected: true },
		'poiAssignment.markArrived',
		{ id: 'pa-1', detected: true },
	],
	[
		{ ...base, id: 'entry', kind: 'poi-acknowledge', poiAssignmentId: 'pa-1' },
		'poiAssignment.acknowledge',
		{ id: 'pa-1' },
	],
	[
		{ ...base, id: 'entry', kind: 'poi-unassign', poiAssignmentId: 'pa-1' },
		'poiAssignment.unassign',
		{ id: 'pa-1' },
	],
	[
		{ ...base, id: 'assignment-id', kind: 'poi-self-assign', poiId: 'poi-1', assetId: 'asset-1' },
		'poiAssignment.assign',
		{ id: 'assignment-id', poiId: 'poi-1', assetId: 'asset-1' },
	],
	[{ ...base, id: 'entry', kind: 'sos-raise' }, 'alert.raiseSos', { operationId: 'op-1' }],
	[
		{
			...base,
			id: 'check-in-id',
			kind: 'solo-check-in',
			soloOutingId: 'outing-1',
			capturedAt: answeredAt,
		},
		'soloOuting.checkIn',
		{ id: 'outing-1', clientId: 'check-in-id', capturedAt: new Date(answeredAt) },
	],
	[
		{ ...base, id: 'entry', kind: 'solo-end', soloOutingId: 'outing-1' },
		'soloOuting.end',
		{ id: 'outing-1' },
	],
	[
		{
			...base,
			id: 'message-id',
			kind: 'message-send',
			targetType: 'operation',
			text: 'Victime prise en charge',
			lat: 48.85,
			lon: 2.35,
			capturedAt: answeredAt,
		},
		'message.send',
		{
			id: 'message-id',
			operationId: 'op-1',
			targetType: 'operation',
			text: 'Victime prise en charge',
			lat: 48.85,
			lon: 2.35,
			capturedAt: new Date(answeredAt),
		},
	],
]

describe('sendOutboxEntry — one procedure per kind', () => {
	it('covers every kind of write', () => {
		expect(new Set(cases.map(([entry]) => entry.kind)).size).toBe(PROCEDURES.length)
	})

	it.each(cases.map(([entry, procedure, input]) => [entry.kind, entry, procedure, input] as const))(
		'sends a %s to its procedure, the same way on a resend',
		async (_kind, entry, procedure, input) => {
			const { client, calls } = fakeClient()

			await sendOutboxEntry(client, entry)
			await sendOutboxEntry(client, entry)

			expect(calls.map((call) => call.procedure)).toEqual([procedure, procedure])
			expect(calls[0]?.input).toMatchObject(input)
			expect(calls[1]?.input).toMatchObject(input)
		},
	)
})
