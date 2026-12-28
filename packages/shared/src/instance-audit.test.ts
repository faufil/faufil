import { describe, expect, it } from 'vitest'

import { buildAuditMetadata } from './instance-audit'

// The origin-stamping is a pure function so this runs without a DB. It is
// exactly the metadata that `logInstanceAuditEvent` writes, so "distinguishable
// written entry" (AC) is demonstrated here at unit speed; the integration test
// then proves it survives the real insert/read round-trip.
describe('buildAuditMetadata — call origin in audit metadata', () => {
	it("stamps origin: 'mcp' for an agent call", () => {
		const meta = buildAuditMetadata({
			actorUserId: 'u1',
			action: 'tracker.rawFrames.viewed',
			description: 'x',
			origin: 'mcp',
		})
		expect(meta.origin).toBe('mcp')
	})

	it('a web-origin entry is distinguishable from an mcp-origin one', () => {
		const web = buildAuditMetadata({
			actorUserId: 'u1',
			action: 'a',
			description: 'x',
			origin: 'web',
		})
		const mcp = buildAuditMetadata({
			actorUserId: 'u1',
			action: 'a',
			description: 'x',
			origin: 'mcp',
		})
		expect(web.origin).toBe('web')
		expect(mcp.origin).toBe('mcp')
		expect(web.origin).not.toBe(mcp.origin)
	})

	it('defaults an unspecified origin to a safe non-mcp value (never silently mcp)', () => {
		const meta = buildAuditMetadata({ actorUserId: 'u1', action: 'a', description: 'x' })
		expect(meta.origin).toBe('web')
		expect(meta.origin).not.toBe('mcp')
	})

	it("preserves the caller's own metadata fields alongside origin", () => {
		const meta = buildAuditMetadata({
			actorUserId: 'u1',
			action: 'tracker.rawFrames.viewed',
			description: 'x',
			metadata: { from: '2026-01-01', to: '2026-01-02' },
			origin: 'mcp',
		})
		expect(meta).toEqual({ from: '2026-01-01', to: '2026-01-02', origin: 'mcp' })
	})

	it('lets the first-class origin win over a stray origin key in caller metadata', () => {
		const meta = buildAuditMetadata({
			actorUserId: 'u1',
			action: 'a',
			description: 'x',
			metadata: { origin: 'spoofed' },
			origin: 'mcp',
		})
		expect(meta.origin).toBe('mcp')
	})
})
