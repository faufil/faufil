import { describe, expect, it } from 'vitest'
import { createdLine } from './agent-columns'

const t = (k: string, o?: Record<string, unknown>) =>
	`${k.split('.').pop()} ${o?.name ?? ''} ${o?.date}`
const agent = { createdByName: 'Ada', createdAt: '2026-12-01T10:00:00Z' }

// The list spells the month out; the Agent page keeps its short date.
describe('createdLine', () => {
	it('keeps the short month by default, as on the Agent page', () => {
		expect(createdLine(t, agent, 'fr')).toBe('createdByOn Ada 1 déc.')
	})

	it('spells the month out when the list asks for it', () => {
		expect(createdLine(t, agent, 'fr', 'long')).toBe('createdByOn Ada 1 décembre')
	})
})
