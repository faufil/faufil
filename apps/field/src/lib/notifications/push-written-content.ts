// A push carries no name and no text. On receipt the phone asks the server,
// with the person's session, what the notification should say. The ring does not wait for it:
// after CONTENT_WAIT_MS the categorical text goes out, and a late answer replaces it in place,
// without ringing again. Never logs the answer: names and messages stay out of diagnostics.
import type { NotificationContent } from '@faufil/domain'

import type { FamilyNotification } from '.'
import { notificationText } from './notification-text'

export const CONTENT_WAIT_MS = 3000

export interface WrittenContentDeps {
	translate: (key: string, options?: Record<string, unknown>) => string
	displayPush: (content: FamilyNotification) => Promise<unknown>
	onError?: (error: unknown) => void
	// Absent (signed out, or a code with no server text) or failing: the categorical text.
	fetchContent?: (logEntryId: string) => Promise<NotificationContent>
	language?: string
}

type Notification = Omit<FamilyNotification, 'id'>

// `generic` is the categorical notification; `id` is stable, so the late text replaces it.
export async function displayWrittenPush(
	push: { logEntryId: string; code: string },
	generic: Notification,
	id: string,
	deps: WrittenContentDeps,
): Promise<void> {
	const written = writtenNotification(push, generic, deps)
	const first = written ? await withinWait(written) : null
	try {
		await deps.displayPush({ ...(first ?? generic), id })
	} catch (error) {
		deps.onError?.(error)
		return
	}
	if (first || !written) return
	const late = await written
	if (late) await deps.displayPush({ ...late, id, silentUpdate: true }).catch(deps.onError)
}

// No server text for a lifted SOS: its push goes to the person, not to an audience.
function writtenNotification(
	push: { logEntryId: string; code: string },
	generic: Notification,
	deps: WrittenContentDeps,
): Promise<Notification | null> | null {
	if (!deps.fetchContent || push.code === 'SOS_LIFTED') return null
	return deps.fetchContent(push.logEntryId).then(
		(content) => {
			const text = notificationText(content, deps.translate, deps.language ?? 'fr', generic.title)
			const authorName = content.kind === 'message' ? content.authorName : null
			return {
				...generic,
				title: text.title || generic.title,
				body: text.body || generic.body,
				...(authorName ? { badge: { authorName } } : {}),
			}
		},
		() => null,
	)
}

const WAITED = Symbol('waited')

async function withinWait(written: Promise<Notification | null>): Promise<Notification | null> {
	let timer: ReturnType<typeof setTimeout> | undefined
	const waited = new Promise<typeof WAITED>((resolve) => {
		timer = setTimeout(() => resolve(WAITED), CONTENT_WAIT_MS)
	})
	const first = await Promise.race([written, waited])
	clearTimeout(timer)
	return first === WAITED ? null : first
}
