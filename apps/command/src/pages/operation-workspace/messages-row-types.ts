import type { RouterOutputs } from '@/lib/trpc'

// The wire row shapes every Messages screen piece needs, declared
// once: `messages-panel.tsx`, `messages-thread-list.tsx`,
// `messages-conversation-header.tsx`, `message-bubble.tsx` and
// `messages-transcript.tsx` all used to redeclare these same three
// `RouterOutputs[...]` aliases independently (Duplicated Code).
export type ThreadRow = RouterOutputs['message']['threads'][number]
export type MessageRow = RouterOutputs['message']['list'][number]
export type RecipientRow = RouterOutputs['message']['recipients'][number]
export type AssetPositionRow = RouterOutputs['position']['listCurrent'][number]
