import type { StoredRow } from './native'

// A stand-in for NavisPhoneMeasuresModule.kt's queue: rows in order, confirmed by number.
export function fakeNativeQueue(count = 0) {
	let rows: StoredRow[] = []
	let nextSeq = 0
	const queue = {
		push(json?: string) {
			const seq = nextSeq++
			rows.push({ seq, json: json ?? JSON.stringify({ seq, capturedAt: seq * 60_000 }) })
		},
		get rows() {
			return rows
		},
		read: jest.fn(async (limit: number) => rows.slice(0, limit)),
		confirm: jest.fn(async (seq: number) => {
			rows = rows.filter((row) => row.seq > seq)
		}),
	}
	for (let i = 0; i < count; i++) queue.push()
	return queue
}
