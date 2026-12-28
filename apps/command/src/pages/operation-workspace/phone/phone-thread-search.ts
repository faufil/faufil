import { z } from 'zod'

import type { ThreadTarget } from '../messages-panel-helpers'

// On a phone the open conversation is in the address, `messages?fil=asset.<id>`,
// so the browser's back button closes it and the list is shown again. The desktop ignores it.
// A malformed value is "absent", as for the camera: the list opens instead of an error.

const ID_TYPES = ['organization', 'team', 'asset'] as const

export const messagesSearchSchema = z.object({
	fil: z.string().max(64).optional().catch(undefined),
})

export function encodeThreadSearch(target: ThreadTarget): string {
	if (target.targetType === 'operation') return 'operation'
	const id = threadId(target)
	return `${target.targetType}.${id}`
}

export function decodeThreadSearch(value: string | undefined): ThreadTarget | null {
	if (!value) return null
	if (value === 'operation') return withId('operation', null)
	const [type, id, ...rest] = value.split('.')
	const known = (ID_TYPES as readonly string[]).includes(type ?? '')
	if (!known || !id || rest.length > 0 || !z.string().uuid().safeParse(id).success) return null
	return withId(type as (typeof ID_TYPES)[number], id)
}

function threadId(target: ThreadTarget): string | null {
	if (target.targetType === 'organization') return target.targetOrganizationId
	if (target.targetType === 'team') return target.targetTeamId
	return target.targetAssetId
}

function withId(type: ThreadTarget['targetType'], id: string | null): ThreadTarget {
	return {
		targetType: type,
		targetOrganizationId: type === 'organization' ? id : null,
		targetTeamId: type === 'team' ? id : null,
		targetAssetId: type === 'asset' ? id : null,
	}
}
