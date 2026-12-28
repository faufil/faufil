import { PersonAvatar } from '@/components/person-avatar'

import type { MessageRow } from './messages-row-types'
import { ThreadAvatar } from './thread-avatar'

// A field group opens on its author's photo, or initials. An author whose account was
// deleted has no name left: their Moyen's icon stands in, never an empty circle.
export function FieldAuthorAvatar({ name, row }: { name: string; row: MessageRow | null }) {
	if (name) return <PersonAvatar name={name} image={row?.authorImage} />
	return <ThreadAvatar nature="asset" assetId={row?.authorAssetId} />
}
