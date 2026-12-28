import { logEntryEventCodeSchema, logEntryLevelSchema } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import { LEGACY_LOG_LEVEL_REMAP, LOG_EVENT_CODE_LEVEL } from './log-levels'

describe('LOG_EVENT_CODE_LEVEL (code→level)', () => {
	it('assigns every known event code a valid 5-tier level', () => {
		for (const code of logEntryEventCodeSchema.options) {
			const level = LOG_EVENT_CODE_LEVEL[code]
			expect(level, `missing level for ${code}`).toBeDefined()
			expect(logEntryLevelSchema.safeParse(level).success, `invalid level for ${code}`).toBe(true)
		}
	})

	it('has no level for a code outside the domain enum', () => {
		// Guards against the map drifting ahead of the schema.
		expect(Object.keys(LOG_EVENT_CODE_LEVEL).sort()).toEqual(
			[...logEntryEventCodeSchema.options].sort(),
		)
	})

	it('pins the anchor points', () => {
		// Session start = 1, Asset reaching its POI = 3.
		expect(LOG_EVENT_CODE_LEVEL.OPERATION_PC_SESSION_STARTED).toBe('1')
		expect(LOG_EVENT_CODE_LEVEL.OPERATION_FIELD_SESSION_STARTED).toBe('1')
		expect(LOG_EVENT_CODE_LEVEL.POI_ASSIGNMENT_ARRIVED).toBe('3')
		expect(LOG_EVENT_CODE_LEVEL.ZONE_STATUS_CHANGED).toBe('3')
	})

	// A message the PC sends starts at its base rung here; an
	// urgent one is bumped one rung higher by `logSystemEvent`'s `level`
	// override at the call site (routers/message.ts), the one documented
	// exception to this table's "no per-call level" rule.
	it("MESSAGE_SENT's base rung leaves room for the urgent bump below level 4 (reserved)", () => {
		expect(LOG_EVENT_CODE_LEVEL.MESSAGE_SENT).toBe('2')
	})
})

describe('LEGACY_LOG_LEVEL_REMAP (migration remap)', () => {
	it('maps the three old values to the reserved anchors', () => {
		expect(LEGACY_LOG_LEVEL_REMAP).toEqual({ info: '1', important: '3', critical: '4' })
	})

	it('produces valid new-scale levels', () => {
		for (const level of Object.values(LEGACY_LOG_LEVEL_REMAP)) {
			expect(logEntryLevelSchema.safeParse(level).success).toBe(true)
		}
		// Crans 2 and 5 are intentionally not produced by the remap — only
		// assignable going forward.
		expect(Object.values(LEGACY_LOG_LEVEL_REMAP)).not.toContain('2')
		expect(Object.values(LEGACY_LOG_LEVEL_REMAP)).not.toContain('5')
	})
})
