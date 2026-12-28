// One recipient told differently from the entry's audience (the person whose SOS was
// lifted, sos-lifted-notice.ts), who is then left out of that audience: one notification, not two.
import { notificationFamilyOf } from '@faufil/domain'

import type { DispatchLogEntry } from './resolve-recipients'
import type { NotificationPayload } from './transport'

export interface PersonalNotice {
	userId: string
	code: string
	target: string
	collapseKey: string
}

export type PersonalNoticeOf = (entry: DispatchLogEntry) => Promise<PersonalNotice | null>

// A failed lookup gives no notice: it must not cost the Responsables their push.
export async function personalNoticeFor(
	entry: DispatchLogEntry,
	noticeOf: PersonalNoticeOf | undefined,
	onError?: (error: unknown) => void,
): Promise<PersonalNotice | null> {
	try {
		return (await noticeOf?.(entry)) ?? null
	} catch (error) {
		onError?.(error)
		return null
	}
}

// The entry's payload, retold for the notice's recipient. Never piercing.
export function personalNoticePayload(
	base: NotificationPayload,
	notice: PersonalNotice,
): NotificationPayload {
	return {
		...base,
		code: notice.code,
		target: notice.target,
		renderMode: 'alert',
		family: notificationFamilyOf({ code: notice.code, level: base.level }),
		collapseKey: notice.collapseKey,
	}
}
