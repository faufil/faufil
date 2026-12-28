import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { HAS_CRITICAL_ALERTS_ENTITLEMENT } from './critical-entitlement'

it('matches the iOS entitlements file', () => {
	const entitlements = readFileSync(
		join(__dirname, '../../../ios/NavisField/NavisField.entitlements'),
		'utf8',
	)
	expect(entitlements.includes('com.apple.developer.usernotifications.critical-alerts')).toBe(
		HAS_CRITICAL_ALERTS_ENTITLEMENT,
	)
})
