// The photo shown next to a person's name. A stored value that is not one of
// our uploaded files is served as null, and the public-link visitor never gets one.
import { ownUploadImage, serverConfig } from '@faufil/domain'

import type { RealtimeEvent } from './realtime-events'

export function profileImage(value: string | null | undefined, hide = false): string | null {
	return hide ? null : ownUploadImage(value, serverConfig().apiBaseUrl)
}

export function withAuthorImage<T extends { authorImage: string | null }>(row: T, hide = false): T {
	return { ...row, authorImage: profileImage(row.authorImage, hide) }
}

export function withUserImage<T extends { userImage: string | null }>(row: T, hide = false): T {
	return { ...row, userImage: profileImage(row.userImage, hide) }
}

// The live events that carry a photo, stripped for the public-link visitor.
export function withoutProfileImages<E extends RealtimeEvent>(event: E, hide: boolean): E {
	if (!hide || !('authorImage' in event)) return event
	return { ...event, authorImage: null }
}
