import { isWrittenAtShown } from '@faufil/domain'

import type { MessageGroup, SenderIdentity, TimelineItem } from './message-timeline'

function isLate(item: TimelineItem | undefined): boolean {
	return item?.kind === 'message' && isWrittenAtShown(item.createdAt, item.writtenAt)
}

// A message joins the open group when it comes from the same emitter. A
// late message neither joins one nor is joined: its « Écrit à » speaks for it alone.
export function joinsGroup(
	group: MessageGroup,
	item: TimelineItem,
	identity: SenderIdentity,
): boolean {
	return (
		!isLate(item) &&
		!isLate(group.items[group.items.length - 1]) &&
		group.senderKind === identity.senderKind &&
		group.senderKey === identity.senderKey
	)
}
