import { eq, lt, messages } from '@faufil/db'
import { z } from 'zod'

import { keysetPage } from '../db-helpers'

// A fil's first page is its most recent `MESSAGE_LIST_PAGE_LIMIT` rows,
// not its oldest. Fetching an older page needs no dedicated `nextCursor` in the
// output: every row already carries its own `createdAt`/`id` (`messageRowSchema`
// in `message.ts`), and those are exactly the keyset a caller replays back as
// `cursor` for the next page — same idiom as `position.listRaw`'s
// `capturedAt`/`id`, minus the wrapper object since there's no other field to
// carry alongside the array.
export const MESSAGE_LIST_PAGE_LIMIT = 200

export const messageListPageInputSchema = z.object({
	cursor: z.object({ createdAt: z.string(), id: z.string() }).nullish(),
})

// Shared by both `message.list` branches: the input's opaque `{ createdAt,
// id }` cursor (see `messageListPageInputSchema`) resolved into a real `Date`
// plus the `ORDER BY createdAt DESC, id DESC` keyset predicate that fetches
// the page strictly older than it. `null`/`undefined` (no cursor — the first,
// most-recent page) resolves to `undefined`, which `and()` drops.
export function messageListCursorCondition(
	cursor: { createdAt: string; id: string } | null | undefined,
) {
	if (!cursor) return undefined
	const createdAt = new Date(cursor.createdAt)
	return keysetPage(
		lt(messages.createdAt, createdAt),
		eq(messages.createdAt, createdAt),
		lt(messages.id, cursor.id),
	)
}
