import { describe, expect, it } from 'vitest'
import { resolveAnalyticsConfig } from './analytics-config'

describe('resolveAnalyticsConfig', () => {
	it('returns both values when both are set', () => {
		expect(
			resolveAnalyticsConfig({
				analyticsUrl: ' https://stats.example ',
				analyticsSiteId: 'site-1',
			}),
		).toEqual({ url: 'https://stats.example', siteId: 'site-1' })
	})

	it('returns nothing when either value is missing or blank', () => {
		expect(resolveAnalyticsConfig(undefined)).toBeUndefined()
		expect(resolveAnalyticsConfig({ analyticsUrl: 'https://stats.example' })).toBeUndefined()
		expect(
			resolveAnalyticsConfig({ analyticsUrl: 'https://stats.example', analyticsSiteId: ' ' }),
		).toBeUndefined()
		expect(resolveAnalyticsConfig({ analyticsSiteId: 'site-1' })).toBeUndefined()
	})
})
