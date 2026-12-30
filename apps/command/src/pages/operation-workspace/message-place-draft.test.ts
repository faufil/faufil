import type { MessageLocation } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import { EMPTY_DRAFT, restoreIntoDraft } from './message-draft-files'
import { readDraft, writeDraft } from './message-drafts'
import type { ThreadTarget } from './messages-panel-helpers'
import { newPendingSend, toSendInput } from './pending-send-files'

const ASSET_THREAD: ThreadTarget = {
	targetType: 'asset',
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: '00000001-0000-4000-8000-000000000000',
}
const ALL: ThreadTarget = {
	targetType: 'operation',
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: null,
}
const POI: MessageLocation = {
	...{ kind: 'poi', id: '00000002-0000-4000-8000-000000000000', name: 'Citerne de Laval' },
	...{ icon: 'Droplets', lat: 44.6824, lon: 5.4513, positionAt: null },
}
const POINT: MessageLocation = {
	...{ kind: 'point', id: null, name: null, icon: null },
	...{ lat: 44.6871, lon: 5.4602, positionAt: null },
}

describe('a place in the draft', () => {
	it('stays with its own fil, even without text', () => {
		const drafts = writeDraft({}, ASSET_THREAD, { ...EMPTY_DRAFT, location: POI })
		expect(readDraft(drafts, ASSET_THREAD).location).toEqual(POI)
		expect(readDraft(drafts, ALL).location).toBeNull()
		expect(writeDraft(drafts, ASSET_THREAD, EMPTY_DRAFT)).toEqual({})
	})

	it('comes back on « Annuler », unless another one was chosen since', () => {
		const sent = { text: 'RAS', urgent: false, replyTo: null, files: [], location: POI }
		expect(restoreIntoDraft(EMPTY_DRAFT, sent).location).toEqual(POI)
		const since = { ...EMPTY_DRAFT, location: POINT }
		expect(restoreIntoDraft(since, sent).location).toEqual(POINT)
	})
})

describe('a place in a send', () => {
	it('goes to the server as chosen, and a retry keeps it', () => {
		const pending = newPendingSend(
			ALL,
			{ text: '', urgent: false, quote: null, location: POI },
			'x',
		)
		expect(pending.status).toBe('sending')
		expect(toSendInput(pending, 'op').location).toEqual({
			kind: 'poi',
			id: POI.id,
			name: 'Citerne de Laval',
			icon: 'Droplets',
			lat: 44.6824,
			lon: 5.4513,
		})
		expect(toSendInput({ ...pending, status: 'failed' }, 'op').location).toMatchObject({
			kind: 'poi',
		})
		const plain = newPendingSend(ALL, { text: 'RAS', urgent: false, quote: null }, 'y')
		expect(toSendInput(plain, 'op').location).toBeUndefined()
	})
})
