import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

// Guards against the drizzle "high-water mark" migration-skip trap that took POI
// creation down in production (missing `poi_types.dangerous`, migration 0037):
// `drizzle-kit migrate` applies a journal entry only when its `when` timestamp is
// greater than the newest already-applied one. Across incremental production
// deploys that means a migration whose `when` predates an earlier-*indexed*
// sibling is silently skipped forever — its `ALTER TABLE` never runs, yet the code
// that depends on it still ships. 0037 was generated (19:17) before 0036 (20:01)
// but merged after it, so once 0036 was applied 0037 fell below the mark and was
// dropped. A merge/rebase that regenerates `meta/_journal.json` is exactly where
// this reordering sneaks in, so it belongs in CI, not a post-deploy incident.
//
// The invariant: journal entries are strictly increasing in BOTH `idx` and `when`
// together — apply-order (idx) must match generation-order (when). A pure file
// read, no database, so it runs in the plain unit pass.
interface JournalEntry {
	idx: number
	when: number
	tag: string
}

function readJournal(): Array<JournalEntry> {
	const journalPath = join(__dirname, '../migrations/meta/_journal.json')
	const journal = JSON.parse(readFileSync(journalPath, 'utf-8')) as { entries: Array<JournalEntry> }
	return journal.entries
}

describe('migrations journal', () => {
	it('orders entries by a strictly increasing idx (no gaps, no duplicates)', () => {
		const entries = readJournal()
		expect(entries.length).toBeGreaterThan(0)
		entries.forEach((entry, position) => {
			expect(entry.idx).toBe(position)
		})
	})

	// The load-bearing assertion: `when` must climb monotonically alongside `idx`.
	// A violation means `drizzle-kit migrate` can strand the offending migration
	// below the high-water mark on an incrementally-migrated database (production),
	// even though a from-scratch migrate would still apply it — which is why local
	// dev and a fresh CI database both look fine while production breaks.
	it('has `when` timestamps strictly increasing in idx order', () => {
		const entries = readJournal()
		const outOfOrder = entries
			.map((entry, i) => ({ entry, previous: entries[i - 1] }))
			.filter(({ entry, previous }) => previous !== undefined && entry.when <= previous.when)
			.map(
				({ entry, previous }) =>
					`${entry.tag} (when=${entry.when}) is not after ${previous.tag} (when=${previous.when})`,
			)
		expect(outOfOrder).toEqual([])
	})
})
