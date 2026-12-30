import { createLogEntryDedup, parsePushPayload, pushNotificationContent } from './push-payload'

const validPayload = {
	code: 'ASSIGNMENT_CHANGED',
	operationId: 'op-1',
	logEntryId: 'log-1',
	level: '2',
	target: 'Me',
	renderMode: 'alert',
	family: 'information',
}

const identityT = (key: string) => key

describe('parsePushPayload', () => {
	it('parses a well-formed signal-minimal payload', () => {
		expect(parsePushPayload(JSON.stringify(validPayload))).toEqual(validPayload)
	})

	it('returns null on non-JSON', () => {
		expect(parsePushPayload('not json')).toBeNull()
	})

	it('returns null when a required field is missing or mistyped', () => {
		const { logEntryId, ...missing } = validPayload
		expect(parsePushPayload(JSON.stringify(missing))).toBeNull()
		expect(parsePushPayload(JSON.stringify({ ...validPayload, level: 2 }))).toBeNull()
	})

	it('returns null on an unknown render mode', () => {
		expect(parsePushPayload(JSON.stringify({ ...validPayload, renderMode: 'bogus' }))).toBeNull()
	})
})

describe('pushNotificationContent', () => {
	it('renders the categorical assignment message keyed by code, with tap target', () => {
		const parsed = parsePushPayload(JSON.stringify(validPayload))
		if (!parsed) throw new Error('payload should parse')
		const content = pushNotificationContent(parsed, identityT)
		expect(content.title).toBe('field.notifications.push.assignment.title')
		expect(content.body).toBe('field.notifications.push.assignment.body')
		expect(content.data).toEqual({ target: 'Me', logEntryId: 'log-1', operationId: 'op-1' })
		// An Information has no button.
		expect(content.buttons).toBeUndefined()
	})

	it('keeps the Alertes tab as the tap target of an Alerte push, with its Journal entry', () => {
		const parsed = parsePushPayload(
			JSON.stringify({
				...validPayload,
				code: 'ALERT_RAISED',
				target: 'Alerts',
				renderMode: 'critical',
			}),
		)
		if (!parsed) throw new Error('payload should parse')
		expect(pushNotificationContent(parsed, identityT).data).toEqual({
			target: 'Alerts',
			logEntryId: 'log-1',
			operationId: 'op-1',
		})
	})

	it('gives an open SOS « Prendre en charge » and « Carte », with the Alerte they act on', () => {
		const parsed = parsePushPayload(
			JSON.stringify({
				...validPayload,
				code: 'ALERT_RAISED',
				level: '5',
				alertId: 'a1',
				family: 'sos',
			}),
		)
		if (!parsed) throw new Error('payload should parse')
		const content = pushNotificationContent(parsed, identityT)
		expect(content.category).toBe('alert')
		expect(content.buttons?.map((button) => button.id)).toEqual(['acknowledge', 'map'])
		expect(content.data).toMatchObject({ alertId: 'a1', operationId: 'op-1' })
	})

	it('gives a destination « Accepter » and « Itinéraire », with its dispatch', () => {
		const parsed = parsePushPayload(
			JSON.stringify({
				...validPayload,
				code: 'POI_ASSIGNMENT_CREATED',
				dispatchId: 'd1',
				family: 'destination',
			}),
		)
		if (!parsed) throw new Error('payload should parse')
		const content = pushNotificationContent(parsed, identityT)
		expect(content.buttons?.map((button) => button.id)).toEqual(['accept', 'route'])
		expect(content.data).toMatchObject({ dispatchId: 'd1' })
	})

	// The server has not said yet whether the person may write in the fil.
	it('shows no « Répondre » on a Message before its text arrived', () => {
		const parsed = parsePushPayload(
			JSON.stringify({ ...validPayload, code: 'MESSAGE_SENT', family: 'message' }),
		)
		if (!parsed) throw new Error('payload should parse')
		expect(pushNotificationContent(parsed, identityT).buttons).toEqual([])
	})

	// An urgent Message says so before it is opened; an ordinary one does not.
	it('tells an urgent Message from an ordinary one by its level', () => {
		const titleAt = (level: string) => {
			const parsed = parsePushPayload(
				JSON.stringify({ ...validPayload, code: 'MESSAGE_SENT', level }),
			)
			if (!parsed) throw new Error('payload should parse')
			return pushNotificationContent(parsed, identityT).title
		}
		expect(titleAt('3')).toBe('field.notifications.push.urgentMessage.title')
		expect(titleAt('2')).toBe('field.notifications.push.message.title')
	})

	it('renders « SOS levé » for the person whose SOS the coordination lifted', () => {
		const parsed = parsePushPayload(JSON.stringify({ ...validPayload, code: 'SOS_LIFTED' }))
		if (!parsed) throw new Error('payload should parse')
		const content = pushNotificationContent(parsed, identityT)
		expect(content.title).toBe('field.notifications.push.sosLifted.title')
		expect(content.body).toBe('field.notifications.push.sosLifted.body')
	})

	it('falls back to a generic message for an unrecognized code', () => {
		const parsed = parsePushPayload(JSON.stringify({ ...validPayload, code: 'SOME_FUTURE_CODE' }))
		if (!parsed) throw new Error('payload should parse')
		const content = pushNotificationContent(parsed, identityT)
		expect(content.title).toBe('field.notifications.push.generic.title')
	})

	it.each([
		['POI_ASSIGNMENT_CREATED', 'dispatch'],
		['POI_ASSIGNMENT_UNASSIGNED', 'unassigned'],
		['ASSET_STATUS_CHANGED', 'status'],
		['ASSET_TEAM_CHANGED', 'team'],
	])('maps the whitelisted code %s to its categorical message', (code, key) => {
		const parsed = parsePushPayload(JSON.stringify({ ...validPayload, code }))
		if (!parsed) throw new Error('payload should parse')
		expect(pushNotificationContent(parsed, identityT).title).toBe(
			`field.notifications.push.${key}.title`,
		)
	})

	it('coerces an unknown navigation target to the Me tab', () => {
		const parsed = parsePushPayload(JSON.stringify({ ...validPayload, target: 'Nowhere' }))
		if (!parsed) throw new Error('payload should parse')
		expect(pushNotificationContent(parsed, identityT).data.target).toBe('Me')
	})
})

describe('createLogEntryDedup', () => {
	it('reports the first sighting as new and repeats as seen (idempotency by logEntryId)', () => {
		const dedup = createLogEntryDedup()
		expect(dedup.seenBefore('log-1')).toBe(false)
		expect(dedup.seenBefore('log-1')).toBe(true)
		expect(dedup.seenBefore('log-2')).toBe(false)
	})

	it('evicts the oldest id past its bound so a long-lived receiver stays bounded', () => {
		const dedup = createLogEntryDedup(2)
		dedup.seenBefore('a')
		dedup.seenBefore('b')
		dedup.seenBefore('c') // evicts 'a'
		expect(dedup.seenBefore('a')).toBe(false) // 'a' was forgotten
		expect(dedup.seenBefore('b')).toBe(false) // 'b' evicted by 'a' re-add
	})
})
